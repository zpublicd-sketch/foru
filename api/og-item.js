const CANONICAL_ORIGIN = 'https://loopa-loop-it.vercel.app';
const DEFAULT_OG_IMAGE = `${CANONICAL_ORIGIN}/og-cover.jpg?v=2`;
const DEFAULT_TITLE = "LOOPA — Don't Buy It. Loop It. | Smart Rental Platform in Morocco";
const DEFAULT_DESCRIPTION =
  'Rent cameras, tools, camping kits & audio from verified owners across Morocco at up to 80% savings — protected by MAD escrow & OTP handover.';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PUBLIC_ITEM_STATUSES = new Set(['available', 'rented']);

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function trimDescription(raw, maxLen = 140) {
  const clean = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

const DEFAULT_IMAGE_META = {
  url: DEFAULT_OG_IMAGE,
  type: 'image/jpeg',
  width: 1200,
  height: 630,
};

function parseImageDimensions(buf, contentType) {
  if (!buf || buf.length < 24) return { width: 0, height: 0 };

  // PNG: 8-byte signature + IHDR chunk (width at 16, height at 20)
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf.toString('ascii', 12, 16) === 'IHDR'
  ) {
    return {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    };
  }

  // JPEG: SOI (0xFFD8) followed by markers until SOF0..SOF3 / SOF5..SOF7 / SOF9..SOF11 / SOF13..SOF15
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1];
      offset += 2;
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      const len = buf.readUInt16BE(offset);
      if (len < 2 || offset + len > buf.length) break;
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 7 < buf.length) {
        return {
          height: buf.readUInt16BE(offset + 3),
          width: buf.readUInt16BE(offset + 5),
        };
      }
      offset += len;
    }
  }

  // Fallback by contentType if header bytes didn't contain SOF within range
  void contentType;
  return { width: 0, height: 0 };
}

function normalizeImageMime(rawContentType, urlPath = '') {
  const lower = String(rawContentType || '').split(';')[0].trim().toLowerCase();
  if (lower === 'image/jpg' || lower === 'image/jpeg') return 'image/jpeg';
  if (lower === 'image/png') return 'image/png';
  if (lower) return lower;
  if (/\.png($|\?)/i.test(urlPath)) return 'image/png';
  if (/\.(jpe?g)($|\?)/i.test(urlPath)) return 'image/jpeg';
  return '';
}

function parseTotalSizeFromHeaders(resp, bufLen) {
  const contentRange = resp.headers.get('content-range') || '';
  const rangeMatch = contentRange.match(/\/(\d+)\s*$/);
  if (rangeMatch) return Number(rangeMatch[1]);
  const contentLength = Number(resp.headers.get('content-length') || 0);
  if (contentLength > 0) return contentLength;
  return bufLen || 0;
}

async function probeImageHead(url, { requireJpeg = false } = {}) {
  try {
    const resp = await fetch(url, {
      method: 'HEAD',
      signal: AbortSignal.timeout(1500),
    });
    if (!resp.ok) {
      return !requireJpeg && resp.status === 405 ? { ok: true, type: '', width: 0, height: 0 } : { ok: false };
    }
    const contentType = normalizeImageMime(resp.headers.get('content-type'), url);
    const contentLength = Number(resp.headers.get('content-length') || 0);
    if (contentType.includes('svg')) return { ok: false };
    if (requireJpeg && contentType !== 'image/jpeg') return { ok: false };
    if (!requireJpeg && contentType && contentType !== 'image/jpeg' && contentType !== 'image/png') {
      return { ok: false };
    }
    if (contentLength > 300_000) return { ok: false };
    return { ok: true, type: contentType, width: 0, height: 0 };
  } catch {
    return { ok: false };
  }
}

async function probeWhatsappImage(url, { requireJpeg = false } = {}) {
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Range: 'bytes=0-32767' },
      signal: AbortSignal.timeout(1500),
    });

    if (resp.status === 405 || resp.status === 416) {
      return await probeImageHead(url, { requireJpeg });
    }
    if (!resp.ok && resp.status !== 206) {
      return { ok: false };
    }

    const contentType = normalizeImageMime(resp.headers.get('content-type'), url);
    if (contentType.includes('svg')) return { ok: false };
    if (requireJpeg && contentType !== 'image/jpeg') return { ok: false };
    if (!requireJpeg && contentType && contentType !== 'image/jpeg' && contentType !== 'image/png') {
      // WhatsApp often drops WebP/AVIF thumbnails; fall back cleanly if format isn't JPEG/PNG
      return { ok: false };
    }

    const buf = Buffer.from(await resp.arrayBuffer());
    const totalBytes = parseTotalSizeFromHeaders(resp, buf.length);
    if (totalBytes > 300_000) return { ok: false };

    const { width, height } = parseImageDimensions(buf, contentType);
    return { ok: true, type: contentType, width, height };
  } catch {
    return { ok: false };
  }
}

export async function resolveWhatsappSafeImageMeta(rawUrl) {
  const candidate = String(rawUrl || '').trim();
  if (!candidate) return { ...DEFAULT_IMAGE_META };

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ...DEFAULT_IMAGE_META };
  }

  if (parsed.protocol !== 'https:') return { ...DEFAULT_IMAGE_META };
  if (/\.svg($|\?)/i.test(parsed.pathname)) return { ...DEFAULT_IMAGE_META };

  // Optimize Unsplash URLs directly into WhatsApp-safe compressed 1200x630 JPEG
  if (parsed.hostname === 'images.unsplash.com') {
    parsed.searchParams.set('fm', 'jpg');
    parsed.searchParams.set('w', '1200');
    parsed.searchParams.set('h', '630');
    parsed.searchParams.set('fit', 'crop');
    parsed.searchParams.set('q', '80');
    return {
      url: parsed.toString(),
      type: 'image/jpeg',
      width: 1200,
      height: 630,
    };
  }

  // Only probe Supabase Image Transform when explicitly enabled on the Supabase plan
  const storageMarker = '/storage/v1/object/public/';
  if (process.env.SUPABASE_ENABLE_IMAGE_TRANSFORM === 'true' && parsed.pathname.includes(storageMarker)) {
    const transformUrl = new URL(parsed.toString());
    transformUrl.pathname = parsed.pathname.replace(storageMarker, '/storage/v1/render/image/public/');
    transformUrl.searchParams.set('width', '1200');
    transformUrl.searchParams.set('height', '630');
    transformUrl.searchParams.set('resize', 'cover');
    transformUrl.searchParams.set('quality', '80');

    const probe = await probeWhatsappImage(transformUrl.toString(), { requireJpeg: true });
    if (probe.ok) {
      return {
        url: transformUrl.toString(),
        type: probe.type || 'image/jpeg',
        width: probe.width || 1200,
        height: probe.height || 630,
      };
    }
  }

  // Verify original HTTPS image is <=300KB JPEG/PNG and extract MIME + dimensions in one request
  const origProbe = await probeWhatsappImage(parsed.toString(), { requireJpeg: false });
  if (origProbe.ok) {
    return {
      url: parsed.toString(),
      type: origProbe.type || '',
      width: origProbe.width || 0,
      height: origProbe.height || 0,
    };
  }

  return { ...DEFAULT_IMAGE_META };
}

export async function resolveWhatsappSafeImageUrl(rawUrl) {
  const meta = await resolveWhatsappSafeImageMeta(rawUrl);
  return meta.url;
}

async function resolveItemOgImageMeta(photos) {
  if (!Array.isArray(photos) || photos.length === 0) return { ...DEFAULT_IMAGE_META };
  for (const candidate of photos.slice(0, 3)) {
    const meta = await resolveWhatsappSafeImageMeta(candidate);
    if (meta.url !== DEFAULT_OG_IMAGE) {
      return meta;
    }
  }
  return { ...DEFAULT_IMAGE_META };
}

export function buildOgHtml({
  item = null,
  imageUrl = DEFAULT_OG_IMAGE,
  imageMeta = null,
  canonicalUrl = `${CANONICAL_ORIGIN}/`,
} = {}) {
  if (!item) {
    const safeTitle = escapeHtml(DEFAULT_TITLE);
    const safeDesc = escapeHtml(DEFAULT_DESCRIPTION);
    const safeImage = escapeHtml(DEFAULT_OG_IMAGE);
    const safeUrl = escapeHtml(canonicalUrl);

    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDesc}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="LOOPA" />
    <meta property="og:url" content="${safeUrl}" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDesc}" />
    <meta property="og:image" content="${safeImage}" />
    <meta property="og:image:secure_url" content="${safeImage}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="LOOPA Smart Peer-to-Peer Rental Platform in Morocco" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${safeImage}" />
  </head>
  <body style="background:#090B10;color:#F8FAFC;font-family:system-ui,sans-serif;padding:32px;text-align:center;">
    <h1>${safeTitle}</h1>
    <p>${safeDesc}</p>
    <p><a href="${safeUrl}" style="color:#E84393;">Visit LOOPA</a></p>
  </body>
</html>`;
  }

  const priceNum = Math.round(Number(item.daily_price_mad || 0));
  const priceLabel = Number.isFinite(priceNum) && priceNum > 0 ? `${priceNum} MAD/day` : 'Smart Rental';
  const rawTitle = `${String(item.title || 'LOOPA Rental').trim()} — ${priceLabel} | LOOPA`;

  const locationParts = [item.city, item.neighborhood].filter(Boolean);
  const locationLabel = locationParts.length > 0 ? locationParts.join(', ') : 'Morocco';
  const descSnippet = trimDescription(item.description, 140);
  const rawDescription = `Rent in ${locationLabel} • Protected by LOOPA MAD Escrow & OTP handover.${
    descSnippet ? ` ${descSnippet}` : ''
  }`;

  const safeTitle = escapeHtml(rawTitle);
  const safeDesc = escapeHtml(rawDescription);
  const effectiveImageUrl = imageMeta?.url || imageUrl || DEFAULT_OG_IMAGE;
  const safeImage = escapeHtml(effectiveImageUrl);
  const safeUrl = escapeHtml(canonicalUrl);
  const safeItemTitle = escapeHtml(item.title || 'LOOPA Equipment');
  const isFallbackCover = safeImage === escapeHtml(DEFAULT_OG_IMAGE);
  const effectiveType = imageMeta?.type || (isFallbackCover ? 'image/jpeg' : normalizeImageMime('', effectiveImageUrl));
  const effectiveWidth = Number(imageMeta?.width || (isFallbackCover ? 1200 : 0));
  const effectiveHeight = Number(imageMeta?.height || (isFallbackCover ? 630 : 0));

  const imageMetaTags = [
    effectiveType ? `<meta property="og:image:type" content="${escapeHtml(effectiveType)}" />` : '',
    effectiveWidth > 0 && effectiveHeight > 0
      ? `<meta property="og:image:width" content="${effectiveWidth}" />\n    <meta property="og:image:height" content="${effectiveHeight}" />`
      : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDesc}" />
    <meta property="og:type" content="product" />
    <meta property="og:site_name" content="LOOPA" />
    <meta property="og:url" content="${safeUrl}" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDesc}" />
    <meta property="og:image" content="${safeImage}" />
    <meta property="og:image:secure_url" content="${safeImage}" />
    ${imageMetaTags}
    <meta property="og:image:alt" content="${safeItemTitle} — LOOPA Smart Rental" />
    <meta property="product:price:amount" content="${escapeHtml(String(priceNum))}" />
    <meta property="product:price:currency" content="MAD" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${safeImage}" />
    <meta name="twitter:image:alt" content="${safeItemTitle} — LOOPA Smart Rental" />
  </head>
  <body style="background:#090B10;color:#F8FAFC;font-family:system-ui,sans-serif;padding:32px;text-align:center;">
    <h1>${safeTitle}</h1>
    <p>${safeDesc}</p>
    <p><a href="${safeUrl}" style="color:#E84393;">Open Listing on LOOPA</a></p>
  </body>
</html>`;
}

export default async function handler(req, res) {
  const rawId = Array.isArray(req.query?.id) ? req.query.id[0] : req.query?.id;
  const itemId = String(rawId || '').trim();

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Vary', 'User-Agent');

  if (!UUID_RE.test(itemId)) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(buildOgHtml({ item: null, canonicalUrl: `${CANONICAL_ORIGIN}/` }));
  }

  const canonicalUrl = `${CANONICAL_ORIGIN}/items/${itemId}`;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(buildOgHtml({ item: null, canonicalUrl }));
  }

  try {
    // STRICT PRIVACY: Query ONLY safe public listing fields — never coordinates, owner contact, or pickup notes.
    const restEndpoint = `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/items?id=eq.${encodeURIComponent(
      itemId
    )}&select=id,title,description,daily_price_mad,deposit_mad,city,neighborhood,category,photos,status&limit=1`;

    const dbRes = await fetch(restEndpoint, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(2500),
    });

    if (!dbRes.ok) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).send(buildOgHtml({ item: null, canonicalUrl }));
    }

    const rows = await dbRes.json();
    const item = Array.isArray(rows) ? rows[0] : null;

    if (!item || !PUBLIC_ITEM_STATUSES.has(String(item.status || '').toLowerCase())) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).send(buildOgHtml({ item: null, canonicalUrl }));
    }

    const safeImageMeta = await resolveItemOgImageMeta(item.photos);
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');

    return res.status(200).send(
      buildOgHtml({
        item,
        imageUrl: safeImageMeta.url,
        imageMeta: safeImageMeta,
        canonicalUrl,
      })
    );
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(buildOgHtml({ item: null, canonicalUrl }));
  }
}

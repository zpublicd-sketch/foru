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

async function probeImageHead(url, { requireJpeg = false } = {}) {
  try {
    const resp = await fetch(url, {
      method: 'HEAD',
      signal: AbortSignal.timeout(1500),
    });
    if (!resp.ok) {
      // Some image CDNs reject HEAD with 405; allow non-SVG HTTPS URLs when not probing a synthetic transform endpoint
      return !requireJpeg && resp.status === 405;
    }
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const contentLength = Number(resp.headers.get('content-length') || 0);
    if (contentType.includes('svg')) return false;
    if (requireJpeg && !contentType.includes('image/jpeg') && !contentType.includes('image/jpg')) {
      return false;
    }
    if (!requireJpeg && contentType && !/^image\/(jpeg|jpg|png)/.test(contentType)) {
      // WhatsApp often drops WebP/AVIF thumbnails; fall back cleanly if format isn't JPEG/PNG
      return false;
    }
    if (contentLength > 300_000) return false;
    return true;
  } catch {
    return false;
  }
}

export async function resolveWhatsappSafeImageUrl(rawUrl) {
  const candidate = String(rawUrl || '').trim();
  if (!candidate) return DEFAULT_OG_IMAGE;

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return DEFAULT_OG_IMAGE;
  }

  if (parsed.protocol !== 'https:') return DEFAULT_OG_IMAGE;
  if (/\.svg($|\?)/i.test(parsed.pathname)) return DEFAULT_OG_IMAGE;

  // Optimize Unsplash URLs directly into WhatsApp-safe compressed JPEG
  if (parsed.hostname === 'images.unsplash.com') {
    parsed.searchParams.set('fm', 'jpg');
    parsed.searchParams.set('w', '1200');
    parsed.searchParams.set('q', '80');
    if (!parsed.searchParams.has('fit')) parsed.searchParams.set('fit', 'crop');
    return parsed.toString();
  }

  // If stored in Supabase Storage, prefer Image Transform JPEG only if verified 200 OK + image/jpeg + <=300KB
  const storageMarker = '/storage/v1/object/public/';
  if (parsed.pathname.includes(storageMarker)) {
    const transformUrl = new URL(parsed.toString());
    transformUrl.pathname = parsed.pathname.replace(storageMarker, '/storage/v1/render/image/public/');
    transformUrl.searchParams.set('width', '1200');
    transformUrl.searchParams.set('height', '630');
    transformUrl.searchParams.set('resize', 'cover');
    transformUrl.searchParams.set('quality', '80');
    transformUrl.searchParams.set('format', 'jpeg');

    if (await probeImageHead(transformUrl.toString(), { requireJpeg: true })) {
      return transformUrl.toString();
    }
  }

  // Verify original HTTPS image is <=300KB JPEG/PNG; otherwise fall back to og-cover.jpg
  if (await probeImageHead(parsed.toString(), { requireJpeg: false })) {
    return parsed.toString();
  }

  return DEFAULT_OG_IMAGE;
}

export function buildOgHtml({ item = null, imageUrl = DEFAULT_OG_IMAGE, canonicalUrl = `${CANONICAL_ORIGIN}/` } = {}) {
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
  const safeImage = escapeHtml(imageUrl || DEFAULT_OG_IMAGE);
  const safeUrl = escapeHtml(canonicalUrl);
  const safeItemTitle = escapeHtml(item.title || 'LOOPA Equipment');
  const isFallbackCover = safeImage === escapeHtml(DEFAULT_OG_IMAGE);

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
    ${
      isFallbackCover
        ? `<meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />`
        : ''
    }
    <meta property="og:image:alt" content="${safeItemTitle} — LOOPA Smart Rental" />
    <meta property="product:price:amount" content="${escapeHtml(String(priceNum))}" />
    <meta property="product:price:currency" content="MAD" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${safeImage}" />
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
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');

  if (!UUID_RE.test(itemId)) {
    return res.status(200).send(buildOgHtml({ item: null, canonicalUrl: `${CANONICAL_ORIGIN}/` }));
  }

  const canonicalUrl = `${CANONICAL_ORIGIN}/items/${itemId}`;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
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
      return res.status(200).send(buildOgHtml({ item: null, canonicalUrl }));
    }

    const rows = await dbRes.json();
    const item = Array.isArray(rows) ? rows[0] : null;

    if (!item || !PUBLIC_ITEM_STATUSES.has(String(item.status || '').toLowerCase())) {
      return res.status(200).send(buildOgHtml({ item: null, canonicalUrl }));
    }

    const primaryPhoto = Array.isArray(item.photos) && item.photos.length > 0 ? item.photos[0] : '';
    const safeImageUrl = await resolveWhatsappSafeImageUrl(primaryPhoto);

    return res.status(200).send(buildOgHtml({ item, imageUrl: safeImageUrl, canonicalUrl }));
  } catch {
    return res.status(200).send(buildOgHtml({ item: null, canonicalUrl }));
  }
}

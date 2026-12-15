import fs from 'node:fs';
import path from 'node:path';
import { buildOgHtml, escapeHtml, resolveWhatsappSafeImageUrl } from '../api/og-item.js';

const root = process.cwd();
const failures = [];

function assert(cond, msg) {
  if (!cond) {
    failures.push(msg);
    console.error(`FAIL: ${msg}`);
  } else {
    console.log(`PASS: ${msg}`);
  }
}

// Parse JPEG SOF0/SOF2 dimensions natively in Node without external dependencies
function getJpegDimensions(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) break;
    const marker = buf[offset + 1];
    offset += 2;
    if (marker === 0xd8 || marker === 0xd9) continue;
    const len = buf.readUInt16BE(offset);
    if (marker >= 0xc0 && marker <= 0xc3) {
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      return { width, height };
    }
    offset += len;
  }
  return null;
}

// 1. Verify public/og-cover.jpg dimensions & size
const coverPath = path.join(root, 'public/og-cover.jpg');
assert(fs.existsSync(coverPath), 'public/og-cover.jpg exists');
if (fs.existsSync(coverPath)) {
  const buf = fs.readFileSync(coverPath);
  const dims = getJpegDimensions(buf);
  assert(Boolean(dims), 'public/og-cover.jpg is a valid JPEG');
  assert(dims?.width === 1200 && dims?.height === 630, `public/og-cover.jpg dimensions are 1200x630 (got ${dims?.width}x${dims?.height})`);
  assert(buf.length < 250 * 1024, `public/og-cover.jpg is under 250 KB (${(buf.length / 1024).toFixed(1)} KB)`);
}

// 2. Verify index.html static Open Graph & Twitter tags
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert(indexHtml.includes('content="https://loopa-loop-it.vercel.app/"'), 'index.html og:url points to https://loopa-loop-it.vercel.app/');
assert(indexHtml.includes('property="og:image" content="https://loopa-loop-it.vercel.app/og-cover.jpg?v=2"'), 'index.html og:image uses absolute HTTPS URL');
assert(indexHtml.includes('property="og:image:secure_url" content="https://loopa-loop-it.vercel.app/og-cover.jpg?v=2"'), 'index.html og:image:secure_url uses absolute HTTPS URL');
assert(indexHtml.includes('property="og:image:type" content="image/jpeg"'), 'index.html og:image:type is image/jpeg');
assert(indexHtml.includes('name="twitter:image" content="https://loopa-loop-it.vercel.app/og-cover.jpg?v=2"'), 'index.html twitter:image uses absolute HTTPS URL');
assert(indexHtml.includes('name="twitter:card" content="summary_large_image"'), 'index.html twitter:card is summary_large_image');

// 3. Verify vercel.json bot-aware rewrite ordering & crawler regex
const vercelJson = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
assert(Array.isArray(vercelJson.rewrites) && vercelJson.rewrites.length >= 2, 'vercel.json contains bot rewrite and SPA fallback');
const botRewriteIdx = vercelJson.rewrites.findIndex(
  (r) => r.source === '/items/:id' && r.destination === '/api/og-item?id=:id'
);
const spaFallbackIdx = vercelJson.rewrites.findIndex((r) => r.source === '/(.*)' && r.destination === '/index.html');
assert(botRewriteIdx === 0 && spaFallbackIdx > botRewriteIdx, 'vercel.json places /items/:id bot rewrite before /(.*) SPA fallback');
const uaRegexStr = vercelJson.rewrites[botRewriteIdx]?.has?.[0]?.value || '';
for (const crawler of ['WhatsApp', 'facebookexternalhit', 'Twitterbot', 'Discordbot', 'TelegramBot', 'LinkedInBot']) {
  assert(uaRegexStr.includes(crawler), `vercel.json user-agent matcher includes ${crawler}`);
}

// 4. Verify api/og-item.js privacy, XSS escaping & output tags
const apiSrc = fs.readFileSync(path.join(root, 'api/og-item.js'), 'utf8');
for (const privateField of ['latitude', 'longitude', 'approx_lat', 'approx_lng', 'item_pickup_instructions', 'phone', 'email']) {
  assert(!apiSrc.includes(privateField), `api/og-item.js does not select or leak ${privateField}`);
}
assert(escapeHtml('<script>"test"&\'x\'</script>') === '&lt;script&gt;&quot;test&quot;&amp;&#39;x&#39;&lt;/script&gt;', 'escapeHtml escapes HTML special chars');

const xssHtml = buildOgHtml({
  item: {
    id: 'b1000000-0000-4000-8000-000000000003',
    title: 'Sony A7 IV "<script>alert(1)</script>"',
    description: 'Cinema camera kit with <img src=x onerror=alert(1)>',
    daily_price_mad: 280,
    city: 'Casablanca',
    neighborhood: 'Maarif',
  },
  imageUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?fm=jpg&w=1200&q=80',
  canonicalUrl: 'https://loopa-loop-it.vercel.app/items/b1000000-0000-4000-8000-000000000003',
});
assert(!xssHtml.includes('<script>alert(1)</script>') && !xssHtml.includes('<img src=x'), 'api/og-item.js HTML output strips/escapes XSS tags');
assert(xssHtml.includes('Sony A7 IV &quot;&lt;script&gt;alert(1)&lt;/script&gt;&quot; — 280 MAD/day | LOOPA'), 'api/og-item.js formats og:title with price & LOOPA');
assert(xssHtml.includes('property="og:type" content="product"'), 'api/og-item.js outputs og:type="product"');
assert(xssHtml.includes('property="product:price:amount" content="280"'), 'api/og-item.js outputs product:price:amount');
assert(xssHtml.includes('property="product:price:currency" content="MAD"'), 'api/og-item.js outputs product:price:currency="MAD"');
assert(xssHtml.includes('name="twitter:card" content="summary_large_image"'), 'api/og-item.js outputs twitter:card="summary_large_image"');

const fallbackHtml = buildOgHtml({ item: null, canonicalUrl: 'https://loopa-loop-it.vercel.app/' });
assert(fallbackHtml.includes('https://loopa-loop-it.vercel.app/og-cover.jpg?v=2'), 'Fallback OG HTML uses og-cover.jpg');

assert((await resolveWhatsappSafeImageUrl('http://insecure.example.com/a.jpg')) === 'https://loopa-loop-it.vercel.app/og-cover.jpg?v=2', 'Rejects non-HTTPS image URLs');
assert((await resolveWhatsappSafeImageUrl('https://loopa.ma/logo.svg')) === 'https://loopa-loop-it.vercel.app/og-cover.jpg?v=2', 'Rejects SVG image URLs');

// 5. Verify ItemDetailPage.jsx browser title & canonical Share UX
const detailSrc = fs.readFileSync(path.join(root, 'src/pages/ItemDetailPage.jsx'), 'utf8');
assert(detailSrc.includes('document.title = `${item.title} — ${price} MAD/day | LOOPA`'), 'ItemDetailPage.jsx syncs document.title');
assert(detailSrc.includes('https://loopa-loop-it.vercel.app/items/${item.id}'), 'ItemDetailPage.jsx uses canonical Vercel URL for Share');

if (failures.length > 0) {
  console.error(`\nOG Preview verification failed with ${failures.length} error(s).`);
  process.exit(1);
}
console.log('\nAll Open Graph & Share preview verification checks passed!');

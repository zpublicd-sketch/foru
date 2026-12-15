import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const failures = [];
const assert = (cond, msg) => {
  if (!cond) {
    failures.push(msg);
    console.error(`FAIL: ${msg}`);
  } else {
    console.log(`PASS: ${msg}`);
  }
};

// 1. Route & component code splitting
const appJsx = read('src/App.jsx');
const appLayoutJsx = read('src/components/ui/AppLayout.jsx');
for (const route of [
  'AdminDashboardPage',
  'DashboardPage',
  'ItemDetailPage',
  'ListItemPage',
  'GroupInvitePage',
  'AccountSuspendedPage',
  'AuthPage',
  'MaintenancePage',
]) {
  assert(
    new RegExp(`const\\s+${route}\\s*=\\s*lazy\\(`).test(appJsx),
    `App.jsx lazy-loads ${route}`
  );
}
assert(appJsx.includes('<Suspense'), 'App.jsx wraps lazy routes in Suspense');
assert(
  /const\s+LoopaAIConcierge\s*=\s*lazy\(/.test(appLayoutJsx) && appLayoutJsx.includes('<Suspense'),
  'AppLayout.jsx lazy-loads LoopaAIConcierge inside Suspense'
);

// 2. Vite manualChunks
const viteCfg = read('vite.config.js');
assert(viteCfg.includes('manualChunks'), 'vite.config.js defines manualChunks');
for (const chunk of ['vendor-react', 'vendor-supabase', 'vendor-motion', 'vendor-icons', 'vendor-charts', 'vendor-map']) {
  assert(viteCfg.includes(chunk), `vite.config.js defines chunk ${chunk}`);
}

// 3. Scroll listeners: passive: true & rAF throttled
const scrollVis = read('src/hooks/useScrollVisibility.jsx');
assert(
  scrollVis.includes("window.addEventListener('scroll', onScroll, { passive: true })") &&
    scrollVis.includes('requestAnimationFrame'),
  'useScrollVisibility.jsx uses passive scroll listener + requestAnimationFrame'
);
const portalHook = read('src/hooks/useAnchoredPortal.js');
assert(
  portalHook.includes("window.addEventListener('scroll', handleScroll, { capture: true, passive: true })") &&
    portalHook.includes('requestAnimationFrame'),
  'useAnchoredPortal.js uses passive+capture scroll listener + requestAnimationFrame'
);

// 4. Repeating cards & heavy blur layers
const indexCss = read('src/index.css');
assert(indexCss.includes('.glass-card') && !/\.glass-card\s*\{[^}]*backdrop-blur-xl/.test(indexCss), 'index.css defines lightweight .glass-card without backdrop-blur-xl');
assert(indexCss.includes('content-visibility: auto'), 'index.css defines content-visibility: auto (.loopa-card-cv)');
assert(!indexCss.includes('transition-all'), 'index.css has zero transition-all utilities');

const spotlight = read('src/components/ui/SpotlightCard.jsx');
assert(
  spotlight.includes('glass-card') && !spotlight.includes('glass-panel') && !spotlight.includes('useState('),
  'SpotlightCard.jsx uses .glass-card and CSS variables without mousemove useState'
);

const itemCard = read('src/components/ui/ItemCard.jsx');
assert(itemCard.includes('React.memo'), 'ItemCard.jsx is wrapped in React.memo');
assert(!itemCard.includes('transition-all'), 'ItemCard.jsx does not use transition-all');
assert(!itemCard.includes('backdrop-blur-xl'), 'ItemCard.jsx does not stack backdrop-blur-xl');
assert(itemCard.includes('loopa-card-cv'), 'ItemCard.jsx applies loopa-card-cv content-visibility');

const bgFlow = read('src/components/ui/BackgroundFlow.jsx');
assert(!/blur-3xl|blur-\[\d+px\]/.test(bgFlow), 'BackgroundFlow.jsx uses radial gradients with zero CSS filter blur');

const homePage = read('src/pages/HomePage.jsx');
assert(!homePage.includes('blur-3xl'), 'HomePage.jsx replaces blur-3xl orbs with radial gradients');

// 5. Image lazy loading & hero LCP priority
assert(itemCard.includes('loading="lazy"') && itemCard.includes('decoding="async"'), 'ItemCard.jsx images use loading="lazy" and decoding="async"');
const userAvatar = read('src/components/ui/UserAvatar.jsx');
assert(userAvatar.includes('loading="lazy"') && userAvatar.includes('decoding="async"'), 'UserAvatar.jsx uses loading="lazy" and decoding="async"');
const orbitalHero = read('src/components/ui/OrbitalHero.jsx');
assert(orbitalHero.includes('loading="eager"') && orbitalHero.includes('fetchPriority="high"'), 'OrbitalHero.jsx sets eager + fetchPriority="high" on LCP hero image');

// 6. Memoized Contexts, safe explicit columns, and SWR cache
for (const ctxFile of [
  'src/context/AuthContext.jsx',
  'src/context/ThemeContext.jsx',
  'src/context/LanguageContext.jsx',
  'src/context/FavoritesContext.jsx',
  'src/context/SiteSettingsContext.jsx',
  'src/context/UIContext.jsx',
]) {
  const src = read(ctxFile);
  assert(src.includes('useMemo('), `${ctxFile} memoizes provider value with useMemo`);
}

const marketplace = read('src/pages/MarketplacePage.jsx');
assert(marketplace.includes('SWR_CACHE_TTL_MS') && marketplace.includes('sessionStorage'), 'MarketplacePage.jsx implements 60s sessionStorage SWR cache');
assert(!marketplace.includes(".select('*',"), 'MarketplacePage.jsx uses explicit safe public columns instead of select(*)');
assert(marketplace.includes('LoopaLeafletMap') && /const\s+LoopaLeafletMap\s*=\s*lazy\(/.test(marketplace), 'MarketplacePage.jsx lazy-loads LoopaLeafletMap');

const realtimeItems = read('src/hooks/useRealtimeItems.jsx');
assert(!realtimeItems.includes(".select('*')"), 'useRealtimeItems.jsx selects explicit public columns');

const notifHook = read('src/hooks/useNotifications.jsx');
assert(!notifHook.includes(".select('*')"), 'useNotifications.jsx selects explicit notification columns');

// 7. index.html preconnect & font swap
const indexHtml = read('index.html');
assert(indexHtml.includes('rel="preconnect"') && indexHtml.includes('supabase.co') && indexHtml.includes('display=swap'), 'index.html includes Supabase preconnect & font display=swap');

if (failures.length > 0) {
  console.error(`\nVerification failed with ${failures.length} error(s).`);
  process.exit(1);
}
console.log('\nAll performance verification checks passed!');

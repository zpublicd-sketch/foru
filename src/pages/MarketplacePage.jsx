import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  LayoutGrid,
  Loader2,
  Map as MapIcon,
  MapPin,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { fetchPublicProfilesMap, isSupabaseConfigured, supabase } from '../lib/supabase';
import { ItemCard } from '../components/ui/ItemCard';
import { MarketplaceFilters } from '../components/marketplace/MarketplaceFilters';
import { MarketplaceSortBar } from '../components/marketplace/MarketplaceSortBar';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { SkeletonGrid } from '../components/ui/PageLoader';
import { useLanguage } from '../context/LanguageContext';
import { useFavorites } from '../context/FavoritesContext';
import { useToast } from '../context/ToastContext';

const LoopaLeafletMap = lazy(() =>
  import('../components/marketplace/LoopaLeafletMap').then((m) => ({ default: m.LoopaLeafletMap }))
);

const ITEMS_PER_PAGE = 6;
const VALID_SORTS = new Set(['newest', 'featured', 'nearest', 'price_asc', 'rating_desc']);
const SWR_CACHE_TTL_MS = 60_000;
const MARKETPLACE_PUBLIC_COLUMNS =
  'id, owner_id, title, description, category, condition, daily_price_mad, deposit_mad, quality_score, city, city_id, neighborhood, neighborhood_id, approx_lat, approx_lng, photos, delivery_available, allows_delivery, allows_pickup, instant_booking, last_minute_discount_pct, resell_enabled, resell_price_mad, is_featured, status, created_at';

function readSwrCache(cacheKey) {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || Date.now() - Number(parsed.ts || 0) > SWR_CACHE_TTL_MS) {
      window.sessionStorage.removeItem(cacheKey);
      return null;
    }
    if (!Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeSwrCache(cacheKey, payload) {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), ...payload }));
  } catch {
    // Ignore storage quota issues
  }
}

function parseBoolParam(val) {
  return val === 'true' || val === '1';
}

export function MarketplacePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { t, tr } = useLanguage();
  const { favoriteIds } = useFavorites();
  const { addToast } = useToast();

  const initialSortRaw = searchParams.get('sort') || 'newest';
  const [sort, setSort] = useState(VALID_SORTS.has(initialSortRaw) ? initialSortRaw : 'newest');
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || 'All');
  const [city, setCity] = useState(searchParams.get('city') || 'All');
  const [neighborhood, setNeighborhood] = useState(searchParams.get('neighborhood') || 'All');
  const [maxPrice, setMaxPrice] = useState(() => {
    const raw = Number(searchParams.get('maxPrice'));
    return Number.isFinite(raw) && raw >= 50 && raw <= 2000 ? raw : 2000;
  });
  const [instantOnly, setInstantOnly] = useState(parseBoolParam(searchParams.get('instant')));
  const [dealsOnly, setDealsOnly] = useState(parseBoolParam(searchParams.get('deals')));
  const [verifiedOnly, setVerifiedOnly] = useState(parseBoolParam(searchParams.get('verified')));
  const [deliveryOnly, setDeliveryOnly] = useState(parseBoolParam(searchParams.get('delivery')));
  const [resellOnly, setResellOnly] = useState(parseBoolParam(searchParams.get('resell')));
  const [savedOnly, setSavedOnly] = useState(parseBoolParam(searchParams.get('saved')));
  const [viewMode, setViewMode] = useState(searchParams.get('view') === 'split' ? 'split' : 'grid');

  const [userCoords, setUserCoords] = useState(null);
  const [locatingNearest, setLocatingNearest] = useState(false);

  const [items, setItems] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [selectedPinId, setSelectedPinId] = useState(null);
  const [pendingNewItems, setPendingNewItems] = useState([]);

  const requestSeqRef = useRef(0);

  // Sync URL query params continuously so refresh / shared links retain exact sort, view & filters
  useEffect(() => {
    const next = new URLSearchParams();
    next.set('sort', sort);
    if (query.trim()) next.set('q', query.trim());
    if (category !== 'All') next.set('category', category);
    if (city !== 'All') next.set('city', city);
    if (neighborhood !== 'All') next.set('neighborhood', neighborhood);
    if (maxPrice < 2000) next.set('maxPrice', String(maxPrice));
    if (instantOnly) next.set('instant', 'true');
    if (dealsOnly) next.set('deals', 'true');
    if (verifiedOnly) next.set('verified', 'true');
    if (deliveryOnly) next.set('delivery', 'true');
    if (resellOnly) next.set('resell', 'true');
    if (savedOnly) next.set('saved', 'true');
    if (viewMode === 'split') next.set('view', 'split');
    setSearchParams(next, { replace: true });
  }, [
    sort,
    query,
    category,
    city,
    neighborhood,
    maxPrice,
    instantOnly,
    dealsOnly,
    verifiedOnly,
    deliveryOnly,
    resellOnly,
    savedOnly,
    viewMode,
    setSearchParams,
  ]);

  const activeFilterPills = useMemo(() => {
    const list = [];
    if (query.trim()) list.push({ key: 'q', label: `"${query.trim()}"` });
    if (category !== 'All') list.push({ key: 'category', label: category });
    if (city !== 'All') list.push({ key: 'city', label: city });
    if (neighborhood !== 'All') list.push({ key: 'neighborhood', label: neighborhood });
    if (maxPrice < 2000) list.push({ key: 'maxPrice', label: `≤ ${maxPrice} MAD` });
    if (instantOnly) list.push({ key: 'instant', label: tr('Instant Booking', 'Instantané', 'حجز فوري') });
    if (dealsOnly) list.push({ key: 'deals', label: tr('Deals', 'Bons Plans', 'عروض') });
    if (verifiedOnly) list.push({ key: 'verified', label: tr('Verified Owners', 'Vérifiés', 'ملاك موثقون') });
    if (deliveryOnly) list.push({ key: 'delivery', label: tr('Delivery', 'Livraison', 'التوصيل') });
    if (resellOnly) list.push({ key: 'resell', label: tr('Resell', 'Achat', 'شراء دائم') });
    if (savedOnly) list.push({ key: 'saved', label: tr('Saved', 'Favoris', 'المحفوظة') });
    return list;
  }, [
    query,
    category,
    city,
    neighborhood,
    maxPrice,
    instantOnly,
    dealsOnly,
    verifiedOnly,
    deliveryOnly,
    resellOnly,
    savedOnly,
    tr,
  ]);

  const resetAllFilters = useCallback(() => {
    setQuery('');
    setCategory('All');
    setCity('All');
    setNeighborhood('All');
    setMaxPrice(2000);
    setInstantOnly(false);
    setDealsOnly(false);
    setVerifiedOnly(false);
    setDeliveryOnly(false);
    setResellOnly(false);
    setSavedOnly(false);
  }, []);

  // Graceful PostgREST fallback query if migration 013 RPC has not yet been executed
  const fetchFallbackPostgrest = useCallback(
    async ({ offset, limit }) => {
      if (!supabase) return { rows: [], count: 0, error: null };

      let qb = supabase
        .from('items')
        .select(MARKETPLACE_PUBLIC_COLUMNS, { count: 'exact' })
        .in('status', ['available']);

      if (category !== 'All') qb = qb.eq('category', category);
      if (city !== 'All') qb = qb.ilike('city', city);
      if (neighborhood !== 'All') qb = qb.ilike('neighborhood', neighborhood);
      if (maxPrice < 2000) qb = qb.lte('daily_price_mad', maxPrice);
      if (instantOnly) qb = qb.eq('instant_booking', true);
      if (dealsOnly) qb = qb.gt('last_minute_discount_pct', 0);
      if (deliveryOnly) qb = qb.eq('delivery_available', true);
      if (resellOnly) qb = qb.eq('resell_enabled', true);
      if (savedOnly) {
        if (favoriteIds.length === 0) return { rows: [], count: 0, error: null };
        qb = qb.in('id', favoriteIds);
      }
      if (query.trim()) {
        const clean = query.trim().replace(/[,%]/g, '');
        if (clean) {
          qb = qb.or(
            `title.ilike.%${clean}%,description.ilike.%${clean}%,city.ilike.%${clean}%,neighborhood.ilike.%${clean}%`
          );
        }
      }

      if (sort === 'featured') {
        qb = qb
          .order('is_featured', { ascending: false })
          .order('quality_score', { ascending: false })
          .order('created_at', { ascending: false })
          .order('id', { ascending: false });
      } else if (sort === 'price_asc') {
        qb = qb.order('daily_price_mad', { ascending: true }).order('id', { ascending: false });
      } else if (sort === 'rating_desc') {
        qb = qb
          .order('quality_score', { ascending: false })
          .order('created_at', { ascending: false })
          .order('id', { ascending: false });
      } else {
        qb = qb.order('created_at', { ascending: false }).order('id', { ascending: false });
      }

      const { data, count, error } = await qb.range(offset, offset + limit - 1);
      if (error) return { rows: [], count: 0, error: error.message };

      const list = data || [];
      const ownerMap = await fetchPublicProfilesMap(list.map((r) => r.owner_id));
      let enriched = list.map((r) => ({ ...r, owner: ownerMap[r.owner_id] || null }));
      if (verifiedOnly) {
        enriched = enriched.filter((r) => r.owner?.verified_owner);
      }

      return { rows: enriched, count: count ?? enriched.length, error: null };
    },
    [
      category,
      city,
      neighborhood,
      maxPrice,
      instantOnly,
      dealsOnly,
      deliveryOnly,
      resellOnly,
      savedOnly,
      verifiedOnly,
      favoriteIds,
      query,
      sort,
    ]
  );

  // Server-side sorted & paginated Marketplace fetch
  const fetchPage = useCallback(
    async ({ offset = 0, append = false } = {}) => {
      if (!isSupabaseConfigured || !supabase) {
        setItems([]);
        setTotalCount(0);
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      const reqId = ++requestSeqRef.current;
      const limit = viewMode === 'split' ? 100 : ITEMS_PER_PAGE;
      const cacheKey = `loopa:mp:${JSON.stringify([
        viewMode,
        sort,
        query.trim(),
        category,
        city,
        neighborhood,
        maxPrice,
        instantOnly,
        dealsOnly,
        verifiedOnly,
        deliveryOnly,
        resellOnly,
      ])}`;

      let servedFromCache = false;
      if (append) {
        setLoadingMore(true);
      } else {
        const cached = !savedOnly && sort !== 'nearest' ? readSwrCache(cacheKey) : null;
        if (cached) {
          setItems(cached.items);
          setTotalCount(Number(cached.totalCount ?? cached.items.length));
          setLoading(false);
          servedFromCache = true;
        } else {
          setLoading(true);
        }
        setFetchError(null);
      }

      if (savedOnly && favoriteIds.length === 0) {
        if (reqId === requestSeqRef.current) {
          setItems([]);
          setTotalCount(0);
          setLoading(false);
          setLoadingMore(false);
        }
        return;
      }

      const { data, error } = await supabase.rpc('get_marketplace_items', {
        p_search: query.trim(),
        p_category: category,
        p_city: city,
        p_neighborhood: neighborhood,
        p_max_price: maxPrice,
        p_instant_only: instantOnly,
        p_deals_only: dealsOnly,
        p_verified_only: verifiedOnly,
        p_delivery_only: deliveryOnly,
        p_resell_only: resellOnly,
        p_saved_ids: savedOnly ? favoriteIds : null,
        p_sort: sort,
        p_user_lat: userCoords?.lat ?? null,
        p_user_lng: userCoords?.lng ?? null,
        p_limit: limit,
        p_offset: offset,
      });

      if (reqId !== requestSeqRef.current) return;

      if (error || !data?.ok) {
        const fb = await fetchFallbackPostgrest({ offset, limit });
        if (reqId !== requestSeqRef.current) return;

        if (fb.error) {
          if (!servedFromCache) setFetchError(fb.error);
        } else {
          setTotalCount(fb.count);
          if (!append && !savedOnly && sort !== 'nearest') {
            writeSwrCache(cacheKey, { items: fb.rows, totalCount: fb.count });
          }
          setItems((prev) => {
            if (!append) return fb.rows;
            const seen = new Set(prev.map((x) => x.id));
            return [...prev, ...fb.rows.filter((x) => !seen.has(x.id))];
          });
        }
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      const nextRows = Array.isArray(data.items) ? data.items : [];
      const nextTotal = Number(data.total_count ?? nextRows.length);
      setTotalCount(nextTotal);
      if (!append && !savedOnly && sort !== 'nearest') {
        writeSwrCache(cacheKey, { items: nextRows, totalCount: nextTotal });
      }
      setItems((prev) => {
        if (!append) return nextRows;
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...nextRows.filter((x) => !seen.has(x.id))];
      });
      setLoading(false);
      setLoadingMore(false);
    },
    [
      viewMode,
      savedOnly,
      favoriteIds,
      query,
      category,
      city,
      neighborhood,
      maxPrice,
      instantOnly,
      dealsOnly,
      verifiedOnly,
      deliveryOnly,
      resellOnly,
      sort,
      userCoords,
      fetchFallbackPostgrest,
    ]
  );

  // Reset pagination to page 1 cleanly on filter, sort, or viewMode change
  useEffect(() => {
    setPendingNewItems([]);
    fetchPage({ offset: 0, append: false });
  }, [fetchPage]);

  // Live Marketplace Pulse: subscribe to Realtime INSERT / newly-available items
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined;

    const subId = Math.random().toString(36).slice(2, 8);
    const channel = supabase
      .channel(`marketplace-pulse-${subId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, async (payload) => {
        const row = payload.new;
        if (!row?.id) return;

        const isLiveStatus = row.status === 'available' || row.status === 'active';
        if (payload.eventType === 'INSERT' && isLiveStatus) {
          setPendingNewItems((prev) => (prev.some((x) => x.id === row.id) ? prev : [row, ...prev]));
        } else if (
          payload.eventType === 'UPDATE' &&
          isLiveStatus &&
          payload.old?.status !== 'available' &&
          payload.old?.status !== 'active'
        ) {
          setPendingNewItems((prev) => (prev.some((x) => x.id === row.id) ? prev : [row, ...prev]));
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const handleSelectSort = (nextMode) => {
    if (nextMode === 'nearest' && !userCoords) {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        addToast({
          title: tr('Geolocation unavailable', 'Géolocalisation indisponible', 'تحديد الموقع غير متاح'),
          description: tr(
            'Pick a Moroccan city from the filter instead.',
            'Sélectionnez plutôt une ville dans le filtre.',
            'اختر مدينتك من قائمة المدن في الأعلى.'
          ),
          type: 'info',
        });
        return;
      }

      setLocatingNearest(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocatingNearest(false);
          setUserCoords({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
          setSort('nearest');
        },
        () => {
          setLocatingNearest(false);
          addToast({
            title: tr('Location permission needed', 'Autorisation requise', 'مطلوب إذن الموقع'),
            description: tr(
              'Enable GPS location or pick your city manually to browse nearby listings.',
              'Activez le GPS ou sélectionnez votre ville manuellement.',
              'فعّل خدمة الموقع GPS أو اختر مدينتك يدوياً لعرض المعدات القريبة.'
            ),
            type: 'info',
          });
        },
        { enableHighAccuracy: false, timeout: 6000 }
      );
      return;
    }

    setSort(nextMode);
  };

  const handleApplyLiveNewItems = () => {
    setPendingNewItems([]);
    fetchPage({ offset: 0, append: false });
  };

  const hasMoreItems = items.length < totalCount;
  const remainingCount = Math.max(0, totalCount - items.length);
  const activePinItem = items.find((i) => i.id === selectedPinId) || items[0] || null;

  const renderPaginationControls = () => {
    if (totalCount === 0 && items.length === 0) return null;
    return (
      <div className="pt-2 flex flex-col items-center gap-3">
        <p className="text-xs font-sans text-slate-500 dark:text-slate-400 rtl:tracking-normal">
          {tr(
            `Showing ${items.length} of ${totalCount} items`,
            `Affichage de ${items.length} sur ${totalCount} articles`,
            `عرض ${items.length} من أصل ${totalCount} منتج`
          )}
        </p>
        {hasMoreItems && (
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => fetchPage({ offset: items.length, append: true })}
            className="inline-flex items-center gap-2 rounded-full bg-loop-gradient px-6 py-2.5 text-xs sm:text-sm font-bold text-white shadow-glow hover:brightness-110 active:brightness-95 disabled:opacity-60 transition-[opacity,filter,transform]"
          >
            {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {tr('View More', 'Voir plus', 'عرض المزيد')} (+{Math.min(ITEMS_PER_PAGE, remainingCount)})
            </span>
          </button>
        )}
      </div>
    );
  };

  const renderEmptyState = (compact = false) => (
    <SpotlightCard innerClassName={`${compact ? 'p-8 sm:p-10' : 'p-10 sm:p-12'} text-center space-y-4`}>
      <p className="font-display font-bold text-xl text-slate-900 dark:text-white rtl:tracking-normal">
        {t('noMatchingGear')}
      </p>
      <p className="text-sm text-slate-500 dark:text-slate-400 rtl:tracking-normal max-w-lg mx-auto">
        {tr(
          `Adjust your filters, ask LOOPA AI, or be the first owner to list this item in ${city === 'All' ? 'Morocco' : city}.`,
          `Ajustez vos filtres, demandez à LOOPA IA ou publiez cet article à ${city === 'All' ? 'Maroc' : city}.`,
          `عدّل الفلاتر أو اسأل مساعد LOOPA أو كن أول من يعرض هذا الغرض في ${city === 'All' ? 'المغرب' : city}.`
        )}
      </p>

      {activeFilterPills.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
          {activeFilterPills.map((chip) => (
            <span
              key={chip.key}
              className="rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3 py-1 text-[11px] text-slate-600 dark:text-slate-300 rtl:tracking-normal"
            >
              {chip.label}
            </span>
          ))}
        </div>
      )}

      <div className="pt-2 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={resetAllFilters}
          className="inline-flex items-center gap-1.5 rounded-full glass-pill px-5 py-2 text-xs font-bold hover:border-[#E84393]/60 transition-colors rtl:tracking-normal"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {t('resetAllFilters')}
        </button>
        <Link to="/list-item" className="rounded-full bg-loop-gradient px-5 py-2 text-xs font-bold text-white">
          {t('listItem')}
        </Link>
      </div>
    </SpotlightCard>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-sans font-semibold uppercase text-[#F97316] ltr:tracking-[0.2em] rtl:tracking-normal">
            {tr(
              <>
                <span dir="ltr" className="inline-block font-mono tracking-wider">LOOPA</span> Nearby &amp; Live Marketplace
              </>,
              <>
                <span dir="ltr" className="inline-block font-mono tracking-wider">LOOPA</span> à Proximité &amp; Marketplace
              </>,
              <>
                السوق المباشر والقريب{' '}
                <span dir="ltr" className="inline-block font-mono tracking-wider">LOOPA</span>
              </>
            )}
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl ltr:tracking-[-0.03em] rtl:tracking-normal text-slate-900 dark:text-white mt-1">
            {tr('Smart Gear Across Morocco', 'Matériel Intelligent Partout au Maroc', 'معدات ذكية عبر أنحاء المغرب')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-full p-1 glass-pill shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors rtl:tracking-normal ${
                viewMode === 'grid'
                  ? 'bg-loop-gradient text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> {tr('Grid', 'Grille', 'شبكة')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors rtl:tracking-normal ${
                viewMode === 'split'
                  ? 'bg-loop-gradient text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" /> {tr('Split Map', 'Carte', 'الخريطة')}
            </button>
          </div>
        </div>
      </div>

      {/* Modular Filter Card (Debounced Search & Slider + Localized Cities) */}
      <MarketplaceFilters
        query={query}
        onQueryChange={setQuery}
        category={category}
        onCategoryChange={setCategory}
        city={city}
        onCityChange={setCity}
        neighborhood={neighborhood}
        onNeighborhoodChange={setNeighborhood}
        maxPrice={maxPrice}
        onMaxPriceChange={setMaxPrice}
        instantOnly={instantOnly}
        onToggleInstant={() => setInstantOnly((v) => !v)}
        dealsOnly={dealsOnly}
        onToggleDeals={() => setDealsOnly((v) => !v)}
        verifiedOnly={verifiedOnly}
        onToggleVerified={() => setVerifiedOnly((v) => !v)}
        deliveryOnly={deliveryOnly}
        onToggleDelivery={() => setDeliveryOnly((v) => !v)}
        resellOnly={resellOnly}
        onToggleResell={() => setResellOnly((v) => !v)}
        savedOnly={savedOnly}
        onToggleSaved={() => setSavedOnly((v) => !v)}
        favoriteCount={favoriteIds.length}
      />

      {/* 3-Part Results, Sort Tabs & List CTA Toolbar */}
      <MarketplaceSortBar
        sort={sort}
        onSelectSort={handleSelectSort}
        totalCount={totalCount}
        loading={loading}
        locatingNearest={locatingNearest}
        activeFilterCount={activeFilterPills.length}
        onClearFilters={resetAllFilters}
      />

      {/* Non-Intrusive Live New-Items Pulse Banner */}
      {pendingNewItems.length > 0 && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleApplyLiveNewItems}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-orange-500 px-4 py-1.5 text-xs font-bold text-white shadow-lg shadow-pink-500/25 hover:brightness-110 transition-[filter,transform] rtl:tracking-normal"
          >
            <Sparkles className="w-3.5 h-3.5 animate-pulse" />
            <span>
              +{pendingNewItems.length}{' '}
              {pendingNewItems.length === 1 ? t('liveNewListing') : t('liveNewListings')}
            </span>
          </button>
        </div>
      )}

      {fetchError && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
          <strong>Supabase permission/schema notice:</strong> {fetchError}.
        </div>
      )}

      {/* Loading Skeleton / Empty State / Results */}
      {loading ? (
        <SkeletonGrid count={6} />
      ) : viewMode === 'grid' ? (
        items.length === 0 ? (
          renderEmptyState(false)
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {items.map((item) => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>
            {renderPaginationControls()}
          </div>
        )
      ) : (
        /* Airbnb-Style Split Map + Listings View (Syncs identically with server filters & sort) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {items.length === 0 ? (
            <div className="order-2 lg:order-1 lg:col-span-7">{renderEmptyState(true)}</div>
          ) : (
            <div className="order-2 lg:order-1 lg:col-span-7 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {items.map((item) => (
                  <div
                    key={item.id}
                    onMouseEnter={() => setSelectedPinId(item.id)}
                    className={selectedPinId === item.id ? 'ring-2 ring-[#E84393] rounded-3xl' : ''}
                  >
                    <ItemCard item={item} compact />
                  </div>
                ))}
              </div>
              {renderPaginationControls()}
            </div>
          )}

          {/* Interactive Neighborhood Map Panel */}
          <div className="order-1 lg:order-2 lg:col-span-5 lg:sticky lg:top-24">
            <SpotlightCard
              className="h-[440px] sm:h-[500px] lg:h-[580px]"
              innerClassName="p-4 flex flex-col justify-between relative overflow-hidden"
              hoverLift={false}
            >
              <div className="flex items-center justify-between gap-2 z-10">
                <div className="min-w-0">
                  <p className="text-[11px] font-sans font-semibold uppercase text-[#F97316] ltr:tracking-wider rtl:tracking-normal">
                    {tr('LOOPA Nearby Interactive Map', 'Carte Interactive LOOPA', 'خريطة LOOPA التفاعلية')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 rtl:tracking-normal">
                    {tr('Click any MAD price pin to inspect & book', 'Cliquez sur un tarif MAD pour réserver', 'انقر على أي سعر للمعاينة والحجز')}
                  </p>
                </div>
                <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[10px] font-mono text-emerald-400 shrink-0">
                  {tr('Live Pins', 'En direct', 'مباشر')} ({items.length})
                </span>
              </div>

              <Suspense fallback={<div className="flex-1 rounded-2xl bg-slate-900/40 animate-pulse" />}>
                <LoopaLeafletMap
                  items={items}
                  selectedPinId={activePinItem?.id || null}
                  onSelectPin={setSelectedPinId}
                  activeCity={city}
                />
              </Suspense>

              {activePinItem && (
                <div className="z-10 rounded-2xl p-3 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center gap-3 hover:border-[#E84393] transition-colors">
                  <img
                    src={
                      activePinItem.photos?.[0] ||
                      'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=400&q=70'
                    }
                    alt={activePinItem.title}
                    loading="lazy"
                    decoding="async"
                    className="w-16 h-16 rounded-xl object-cover shrink-0 bg-[#F6F4EE]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                      {activePinItem.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                      <MapPin className="w-3 h-3 text-[#F97316] shrink-0" /> {activePinItem.city} • {activePinItem.neighborhood}
                    </p>
                    <p className="font-mono text-xs font-bold text-emerald-500 mt-0.5">
                      {activePinItem.daily_price_mad} {tr('MAD/day', 'MAD/jour', 'درهم/يوم')} • {tr('Quality', 'Qualité', 'الجودة')} {activePinItem.quality_score}/100
                    </p>
                  </div>
                  <Link
                    to={`/items/${activePinItem.id}`}
                    className="shrink-0 rounded-full bg-loop-gradient px-3.5 py-2 text-[11px] font-bold text-white shadow-sm hover:brightness-110 transition-[filter,transform]"
                  >
                    {tr('Inspect & Book', 'Voir & Réserver', 'معاينة وحجز')}
                  </Link>
                </div>
              )}
            </SpotlightCard>
          </div>
        </div>
      )}
    </div>
  );
}

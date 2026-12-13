import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  Compass,
  Flame,
  Layers,
  LayoutGrid,
  Map as MapIcon,
  MapPin,
  Search,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Zap,
} from 'lucide-react';
import { useRealtimeItems } from '../hooks/useRealtimeItems';
import { ItemCard } from '../components/ui/ItemCard';
import { LoopaLeafletMap } from '../components/marketplace/LoopaLeafletMap';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { ModernSelect } from '../components/ui/ModernSelect';
import { ModernRange } from '../components/ui/ModernRange';
import { SkeletonGrid } from '../components/ui/PageLoader';
import { useLanguage } from '../context/LanguageContext';
import { useFavorites } from '../context/FavoritesContext';
import { CATEGORIES, MOROCCAN_CITIES, getCategoryDisplay, getCitySelectOptions } from '../utils/loopaLogic';

export function MarketplacePage() {
  const [searchParams] = useSearchParams();
  const { lang, t, tr } = useLanguage();
  const { items, loading, error: itemsError } = useRealtimeItems({ enableToastOnInsert: true });
  const { favoriteSet, favoriteIds } = useFavorites();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || 'All');
  const [city, setCity] = useState(searchParams.get('city') || 'All');
  const [neighborhood, setNeighborhood] = useState('All');
  const [maxPrice, setMaxPrice] = useState(2000);
  const [instantOnly, setInstantOnly] = useState(false);
  const [dealsOnly, setDealsOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [deliveryOnly, setDeliveryOnly] = useState(false);
  const [resellOnly, setResellOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const ITEMS_PER_PAGE = 6;
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'split'
  const [selectedPinId, setSelectedPinId] = useState(null);
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_PAGE);

  useEffect(() => {
    setVisibleCount(ITEMS_PER_PAGE);
  }, [query, category, city, neighborhood, maxPrice, instantOnly, dealsOnly, verifiedOnly, deliveryOnly, resellOnly, savedOnly]);

  const cityObj = MOROCCAN_CITIES.find((c) => c.name === city);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (item.status !== 'available') return false;
      if (category !== 'All' && item.category !== category) return false;
      if (city !== 'All' && item.city !== city) return false;
      if (neighborhood !== 'All' && item.neighborhood !== neighborhood) return false;
      if (maxPrice < 2000 && Number(item.daily_price_mad || 0) > maxPrice) return false;
      if (instantOnly && !item.instant_booking) return false;
      if (dealsOnly && Number(item.last_minute_discount_pct || 0) <= 0) return false;
      if (verifiedOnly && !item.owner?.verified_owner) return false;
      if (deliveryOnly && !item.delivery_available) return false;
      if (resellOnly && !item.resell_enabled) return false;
      if (savedOnly && !favoriteSet.has(item.id)) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        const hay = `${item.title} ${item.description} ${item.category} ${item.city} ${item.neighborhood}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, category, city, neighborhood, maxPrice, instantOnly, dealsOnly, verifiedOnly, deliveryOnly, resellOnly, savedOnly, favoriteSet, query]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount]
  );
  const hasMoreItems = visibleCount < filteredItems.length;
  const activePinItem = filteredItems.find((i) => i.id === selectedPinId) || filteredItems[0] || null;

  const renderPaginationControls = () => {
    if (filteredItems.length === 0) return null;
    const remaining = Math.max(0, filteredItems.length - visibleItems.length);
    return (
      <div className="pt-2 flex flex-col items-center gap-3">
        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
          {tr(
            `Showing ${visibleItems.length} of ${filteredItems.length} items`,
            `Affichage de ${visibleItems.length} sur ${filteredItems.length} articles`,
            `عرض ${visibleItems.length} من أصل ${filteredItems.length} منتج`
          )}
        </p>
        {hasMoreItems && (
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + ITEMS_PER_PAGE)}
            className="rounded-full bg-loop-gradient px-6 py-2.5 text-xs sm:text-sm font-bold text-white shadow-glow hover:brightness-110 active:brightness-95 transition-all"
          >
            {tr('View More', 'Voir plus', 'عرض المزيد')} (+{Math.min(ITEMS_PER_PAGE, remaining)})
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#F97316]">
            {tr('LOOPA Nearby & Live Marketplace', 'LOOPA à Proximité & Marketplace', 'السوق المباشر والقريب LOOPA')}
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-[-0.03em] text-slate-900 dark:text-white mt-1">
            {tr('Smart Gear Across Morocco', 'Matériel Intelligent Partout au Maroc', 'معدات ذكية عبر أنحاء المغرب')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-full p-1 glass-pill shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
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
              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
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

      {/* Filter Bar */}
      <SpotlightCard innerClassName="p-4 sm:p-5 space-y-4" hoverLift={false}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2 relative group">
            <Search className="w-4 h-4 text-slate-400 group-focus-within:text-[#E84393] transition-colors absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr('Search cameras, drills, tents...', 'Chercher caméras, perceuses, tentes...', 'ابحث عن كاميرا، مثقاب، خيمة...')}
              className="loopa-input ps-10 pe-4"
            />
          </div>

          <ModernSelect
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            icon={Layers}
            ariaLabel={tr('Category', 'Catégorie', 'الفئة')}
            options={[
              { value: 'All', label: tr('All Categories', 'Toutes les Catégories', 'كل الفئات') },
              ...CATEGORIES.map((c) => ({ value: c.id, label: getCategoryDisplay(c, lang).label })),
            ]}
          />

          <ModernSelect
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setNeighborhood('All');
            }}
            icon={MapPin}
            ariaLabel={tr('City', 'Ville', 'المدينة')}
            searchPlaceholder={tr('Search city...', 'Chercher une ville...', 'ابحث عن مدينة...')}
            options={[
              { value: 'All', label: tr('All Morocco Cities', 'Toutes les Villes', 'كل مدن المغرب') },
              ...getCitySelectOptions(lang),
            ]}
          />

          <ModernSelect
            value={neighborhood}
            onChange={(e) => setNeighborhood(e.target.value)}
            disabled={!cityObj}
            icon={Compass}
            ariaLabel={tr('Neighborhood', 'Quartier', 'الحي')}
            searchPlaceholder={tr('Search neighborhood...', 'Chercher un quartier...', 'ابحث عن حي...')}
            options={[
              { value: 'All', label: tr('All Neighborhoods', 'Tous les Quartiers', 'كل الأحياء') },
              ...(cityObj?.neighborhoods.map((n) => ({ value: n, label: n })) || []),
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200/70 dark:border-white/10">
          {/* Toggle Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { active: instantOnly, toggle: () => setInstantOnly((v) => !v), label: tr('Instant Booking', 'Réservation Instantanée', 'حجز فوري'), icon: Zap },
              { active: dealsOnly, toggle: () => setDealsOnly((v) => !v), label: tr('Last-Minute Deals', 'Bons Plans Dernière Minute', 'عروض اللحظة الأخيرة'), icon: Flame },
              { active: verifiedOnly, toggle: () => setVerifiedOnly((v) => !v), label: tr('Verified Owners', 'Propriétaires Vérifiés', 'ملاك موثقون'), icon: ShieldCheck },
              { active: deliveryOnly, toggle: () => setDeliveryOnly((v) => !v), label: tr('Delivery Available', 'Livraison Disponible', 'التوصيل متاح'), icon: Truck },
              { active: resellOnly, toggle: () => setResellOnly((v) => !v), label: tr('LOOPA Resell (Buy)', 'Achat LOOPA Resell', 'شراء دائم LOOPA'), icon: ShoppingBag },
              ...(favoriteIds.length > 0
                ? [{ active: savedOnly, toggle: () => setSavedOnly((v) => !v), label: `${tr('Saved', 'Favoris', 'المحفوظة')} (${favoriteIds.length})`, icon: Bookmark }]
                : []),
            ].map((pill) => {
              const Icon = pill.icon;
              return (
                <button
                  key={pill.label}
                  type="button"
                  onClick={pill.toggle}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors duration-200 ${
                    pill.active
                      ? 'bg-loop-gradient text-white border-transparent shadow-sm'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-[#E84393]/60 hover:bg-[#E84393]/[0.08] hover:text-[#E84393] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Max Price Slider */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full sm:w-auto min-w-0">
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              {tr('Max:', 'Max :', 'الحد الأقصى:')}{' '}
              <strong className="text-slate-900 dark:text-white">
                {maxPrice >= 2000 ? `2000+ ${tr('MAD/d', 'MAD/j', 'درهم/يوم')}` : `${maxPrice} ${tr('MAD/d', 'MAD/j', 'درهم/يوم')}`}
              </strong>
            </span>
            <ModernRange
              min={50}
              max={2000}
              step={25}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              ariaLabel="Maximum daily price"
              className="flex-1 min-w-[110px] sm:w-32 sm:flex-none max-w-full"
            />
          </div>
        </div>
      </SpotlightCard>

      {/* Results Count */}
      <div className="flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400">
        <span>
          {loading
            ? tr('Syncing live listings...', 'Synchronisation en direct...', 'جاري مزامنة الإعلانات...')
            : `${filteredItems.length} ${tr('live items available', 'articles disponibles', 'منتج متاح الآن')}`}
        </span>
        <Link to="/list-item" className="text-[#E84393] font-sans font-semibold hover:underline">
          + {tr('List your own item', 'Publier votre article', 'اعرض منتجك للكراء')}
        </Link>
      </div>

      {itemsError && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
          <strong>Supabase permission/schema notice:</strong> {itemsError}. Run{' '}
          <code className="font-mono">supabase/migrations/001_loopa_schema.sql</code> and{' '}
          <code className="font-mono">supabase/migrations/003_grants_fix.sql</code> in your Supabase SQL Editor.
        </div>
      )}

      {/* Loading Skeleton / Empty State / Results */}
      {loading ? (
        <SkeletonGrid count={6} />
      ) : viewMode === 'grid' ? (
        filteredItems.length === 0 ? (
          <SpotlightCard className="p-12 text-center">
            <p className="font-display font-bold text-xl text-slate-900 dark:text-white">
              {t('noMatchingGear')}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {tr(
                `Adjust your filters, ask LOOPA AI, or be the first owner to list this item in ${city === 'All' ? 'Morocco' : city}.`,
                `Ajustez vos filtres, demandez à LOOPA IA ou publiez cet article à ${city === 'All' ? 'Maroc' : city}.`,
                `عدّل الفلاتر أو اسأل مساعد LOOPA أو كن أول من يعرض هذا الغرض في ${city === 'All' ? 'المغرب' : city}.`
              )}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => {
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
                }}
                className="rounded-full glass-pill px-5 py-2 text-xs font-bold"
              >
                {t('resetFilters')}
              </button>
              <Link to="/list-item" className="rounded-full bg-loop-gradient px-5 py-2 text-xs font-bold text-white">
                {t('listItem')}
              </Link>
            </div>
          </SpotlightCard>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {visibleItems.map((item) => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>
            {renderPaginationControls()}
          </div>
        )
      ) : (
        /* Airbnb-Style Split Map + Listings View (Map on top for mobile/tablet, side-by-side on desktop) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {filteredItems.length === 0 ? (
            <div className="order-2 lg:order-1 lg:col-span-7">
              <SpotlightCard className="p-10 text-center">
                <p className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  {t('noMatchingGear')}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {tr(
                    'Reset filters or pick another Moroccan city on the map.',
                    'Réinitialisez les filtres ou choisissez une autre ville sur la carte.',
                    'أعد ضبط الفلاتر أو اختر مدينة مغربية أخرى على الخريطة.'
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => {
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
                  }}
                  className="mt-4 rounded-full glass-pill px-5 py-2 text-xs font-bold"
                >
                  {t('resetFilters')}
                </button>
              </SpotlightCard>
            </div>
          ) : (
            <div className="order-2 lg:order-1 lg:col-span-7 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {visibleItems.map((item) => (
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

          {/* Interactive Neighborhood Map Panel (top on mobile/tablet, sticky right column on desktop) */}
          <div className="order-1 lg:order-2 lg:col-span-5 lg:sticky lg:top-24">
            <SpotlightCard
              className="h-[440px] sm:h-[500px] lg:h-[580px]"
              innerClassName="p-4 flex flex-col justify-between relative overflow-hidden"
              hoverLift={false}
            >
              <div className="flex items-center justify-between gap-2 z-10">
                <div className="min-w-0">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#F97316]">
                    {tr('LOOPA Nearby Interactive Map', 'Carte Interactive LOOPA', 'خريطة LOOPA التفاعلية')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr('Click any MAD price pin to inspect & book', 'Cliquez sur un tarif MAD pour réserver', 'انقر على أي سعر للمعاينة والحجز')}
                  </p>
                </div>
                <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[10px] font-mono text-emerald-400 shrink-0">
                  {tr('Live Pins', 'En direct', 'مباشر')} ({filteredItems.length})
                </span>
              </div>

              {/* Real Interactive Leaflet + OpenStreetMap Map */}
              <LoopaLeafletMap
                items={filteredItems}
                selectedPinId={activePinItem?.id || null}
                onSelectPin={setSelectedPinId}
                activeCity={city}
              />

              {/* Selected Pin Card Preview */}
              {activePinItem && (
                <div className="z-10 rounded-2xl p-3 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center gap-3 hover:border-[#E84393] transition-colors">
                  <img
                    src={
                      activePinItem.photos?.[0] ||
                      'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=400&q=70'
                    }
                    alt={activePinItem.title}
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
                    className="shrink-0 rounded-full bg-loop-gradient px-3.5 py-2 text-[11px] font-bold text-white shadow-sm hover:brightness-110 transition-all"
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

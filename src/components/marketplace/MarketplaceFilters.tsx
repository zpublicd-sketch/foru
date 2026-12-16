import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Compass,
  Flame,
  Layers,
  MapPin,
  Search,
  ShieldCheck,
  ShoppingBag,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { SpotlightCard } from '../ui/SpotlightCard';
import { ModernSelect } from '../ui/ModernSelect';
import { ModernRange } from '../ui/ModernRange';
import { useLanguage } from '../../context/LanguageContext';
import { CATEGORIES, getCategoryDisplay } from '../../utils/loopaLogic';
import {
  MOROCCO_LOCATIONS,
  getLocalizedCityName,
  getLocalizedNeighborhoodName,
} from '../../data/moroccoLocations';

interface MarketplaceFiltersProps {
  query: string;
  onQueryChange: (val: string) => void;
  category: string;
  onCategoryChange: (val: string) => void;
  city: string;
  onCityChange: (val: string) => void;
  neighborhood: string;
  onNeighborhoodChange: (val: string) => void;
  maxPrice: number;
  onMaxPriceChange: (val: number) => void;
  instantOnly: boolean;
  onToggleInstant: () => void;
  dealsOnly: boolean;
  onToggleDeals: () => void;
  verifiedOnly: boolean;
  onToggleVerified: () => void;
  deliveryOnly: boolean;
  onToggleDelivery: () => void;
  resellOnly: boolean;
  onToggleResell: () => void;
  savedOnly: boolean;
  onToggleSaved: () => void;
  favoriteCount: number;
}

export const MarketplaceFilters: React.FC<MarketplaceFiltersProps> = ({
  query,
  onQueryChange,
  category,
  onCategoryChange,
  city,
  onCityChange,
  neighborhood,
  onNeighborhoodChange,
  maxPrice,
  onMaxPriceChange,
  instantOnly,
  onToggleInstant,
  dealsOnly,
  onToggleDeals,
  verifiedOnly,
  onToggleVerified,
  deliveryOnly,
  onToggleDelivery,
  resellOnly,
  onToggleResell,
  savedOnly,
  onToggleSaved,
  favoriteCount,
}) => {
  const { lang, tr } = useLanguage();
  const safeLang = (lang === 'ar' || lang === 'fr' ? lang : 'en') as 'en' | 'fr' | 'ar';

  const [searchDraft, setSearchDraft] = useState(query);
  const [priceDraft, setPriceDraft] = useState(maxPrice);

  useEffect(() => {
    setSearchDraft(query);
  }, [query]);

  useEffect(() => {
    setPriceDraft(maxPrice);
  }, [maxPrice]);

  // 300ms Debounced search input
  useEffect(() => {
    if (searchDraft === query) return undefined;
    const timer = setTimeout(() => {
      onQueryChange(searchDraft);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchDraft, query, onQueryChange]);

  // 200ms Debounced price slider
  useEffect(() => {
    if (priceDraft === maxPrice) return undefined;
    const timer = setTimeout(() => {
      onMaxPriceChange(priceDraft);
    }, 200);
    return () => clearTimeout(timer);
  }, [priceDraft, maxPrice, onMaxPriceChange]);

  const selectedCityObj = useMemo(() => {
    if (!city || city === 'All') return null;
    const needle = city.toLowerCase();
    return (
      MOROCCO_LOCATIONS.find(
        (c) =>
          c.name_en.toLowerCase() === needle ||
          c.id === needle ||
          c.name_fr.toLowerCase() === needle ||
          c.name_ar === city
      ) || null
    );
  }, [city]);

  const cityOptions = useMemo(
    () => [
      { value: 'All', label: tr('All Morocco Cities', 'Toutes les Villes', 'كل مدن المغرب') },
      ...MOROCCO_LOCATIONS.map((c) => ({
        value: c.name_en,
        label: getLocalizedCityName(c, safeLang),
      })),
    ],
    [safeLang, tr]
  );

  const neighborhoodOptions = useMemo(
    () => [
      { value: 'All', label: tr('All Neighborhoods', 'Tous les Quartiers', 'كل الأحياء') },
      ...(selectedCityObj?.neighborhoods.map((n) => ({
        value: n.name_en,
        label: getLocalizedNeighborhoodName(n, safeLang),
      })) || []),
    ],
    [selectedCityObj, safeLang, tr]
  );

  const pills = [
    {
      active: instantOnly,
      toggle: onToggleInstant,
      label: tr('Instant Booking', 'Réservation Instantanée', 'حجز فوري'),
      icon: Zap,
    },
    {
      active: dealsOnly,
      toggle: onToggleDeals,
      label: tr('Last-Minute Deals', 'Bons Plans Dernière Minute', 'عروض اللحظة الأخيرة'),
      icon: Flame,
    },
    {
      active: verifiedOnly,
      toggle: onToggleVerified,
      label: tr('Verified Owners', 'Propriétaires Vérifiés', 'ملاك موثقون'),
      icon: ShieldCheck,
    },
    {
      active: deliveryOnly,
      toggle: onToggleDelivery,
      label: tr('Delivery Available', 'Livraison Disponible', 'التوصيل متاح'),
      icon: Truck,
    },
    {
      active: resellOnly,
      toggle: onToggleResell,
      label: tr('LOOPA Resell (Buy)', 'Achat LOOPA Resell', 'شراء دائم LOOPA'),
      icon: ShoppingBag,
    },
    ...(favoriteCount > 0 || savedOnly
      ? [
          {
            active: savedOnly,
            toggle: onToggleSaved,
            label: `${tr('Saved', 'Favoris', 'المحفوظة')} (${favoriteCount})`,
            icon: Bookmark,
          },
        ]
      : []),
  ];

  return (
    <SpotlightCard innerClassName="p-4 sm:p-5 space-y-4" hoverLift={false}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="lg:col-span-2 relative group">
          <Search className="w-4 h-4 text-slate-400 group-focus-within:text-[#E84393] transition-colors absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            aria-label={tr('Search marketplace gear', 'Rechercher du matériel', 'البحث عن المعدات')}
            placeholder={tr(
              'Search cameras, drills, tents...',
              'Chercher caméras, perceuses, tentes...',
              'ابحث عن كاميرا، مثقاب، خيمة...'
            )}
            className="loopa-input ps-10 pe-9"
          />
          {searchDraft && (
            <button
              type="button"
              onClick={() => {
                setSearchDraft('');
                onQueryChange('');
              }}
              aria-label={tr('Clear search', 'Effacer recherche', 'مسح البحث')}
              className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#E84393] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <ModernSelect
          value={category}
          onChange={(e: any) => onCategoryChange(e.target.value)}
          icon={Layers}
          ariaLabel={tr('Category', 'Catégorie', 'الفئة')}
          options={[
            { value: 'All', label: tr('All Categories', 'Toutes les Catégories', 'كل الفئات') },
            ...CATEGORIES.map((c) => ({ value: c.id, label: getCategoryDisplay(c, lang).label })),
          ]}
        />

        <ModernSelect
          value={city}
          onChange={(e: any) => {
            onCityChange(e.target.value);
            onNeighborhoodChange('All');
          }}
          icon={MapPin}
          ariaLabel={tr('City', 'Ville', 'المدينة')}
          searchPlaceholder={tr('Search city...', 'Chercher une ville...', 'ابحث عن مدينة...')}
          options={cityOptions}
        />

        <ModernSelect
          value={neighborhood}
          onChange={(e: any) => onNeighborhoodChange(e.target.value)}
          disabled={!selectedCityObj}
          icon={Compass}
          ariaLabel={tr('Neighborhood', 'Quartier', 'الحي')}
          searchPlaceholder={tr('Search neighborhood...', 'Chercher un quartier...', 'ابحث عن حي...')}
          options={neighborhoodOptions}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200/70 dark:border-white/10">
        {/* Toggle Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {pills.map((pill) => {
            const Icon = pill.icon;
            return (
              <button
                key={pill.label}
                type="button"
                onClick={pill.toggle}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors duration-200 rtl:tracking-normal ${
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

        {/* Debounced Max Price Slider (RTL tracking-normal safe) */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full sm:w-auto min-w-0">
          <span className="text-xs font-sans text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 rtl:tracking-normal">
            {tr('Max:', 'Max :', 'الحد الأقصى:')}{' '}
            <strong className="text-slate-900 dark:text-white font-semibold tabular-nums">
              {priceDraft >= 2000 ? (
                <>
                  <span dir="ltr" className="inline-block">2000+</span>{' '}
                  {tr('MAD/d', 'MAD/j', 'درهم/يوم')}
                </>
              ) : (
                <>
                  <span dir="ltr" className="inline-block">{priceDraft}</span>{' '}
                  {tr('MAD/d', 'MAD/j', 'درهم/يوم')}
                </>
              )}
            </strong>
          </span>
          <ModernRange
            min={50}
            max={2000}
            step={25}
            value={priceDraft}
            onChange={(e: any) => setPriceDraft(Number(e.target.value))}
            ariaLabel={tr('Maximum daily price', 'Prix max par jour', 'السعر الأقصى لليوم')}
            className="flex-1 min-w-[110px] sm:w-32 sm:flex-none max-w-full"
          />
        </div>
      </div>
    </SpotlightCard>
  );
};

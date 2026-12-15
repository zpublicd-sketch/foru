import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownNarrowWide,
  Flame,
  Loader2,
  Navigation,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export type MarketplaceSortMode = 'newest' | 'featured' | 'nearest' | 'price_asc' | 'rating_desc';

interface MarketplaceSortBarProps {
  sort: MarketplaceSortMode;
  onSelectSort: (mode: MarketplaceSortMode) => void;
  totalCount: number;
  loading?: boolean;
  locatingNearest?: boolean;
  activeFilterCount: number;
  onClearFilters: () => void;
}

export const MarketplaceSortBar: React.FC<MarketplaceSortBarProps> = ({
  sort,
  onSelectSort,
  totalCount,
  loading = false,
  locatingNearest = false,
  activeFilterCount,
  onClearFilters,
}) => {
  const { t, tr } = useLanguage();

  const sortOptions: Array<{
    id: MarketplaceSortMode;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'newest', label: t('sortNewest'), icon: Sparkles },
    { id: 'featured', label: t('sortFeatured'), icon: Flame },
    { id: 'nearest', label: t('sortNearest'), icon: Navigation },
    { id: 'price_asc', label: t('sortPriceAsc'), icon: ArrowDownNarrowWide },
    { id: 'rating_desc', label: t('sortRatingDesc'), icon: Star },
  ];

  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 py-1">
      {/* Start: Item Count Badge + Conditional Clear Filters Pill */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 ltr:tracking-normal rtl:tracking-normal">
          <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
            {loading ? '…' : totalCount}
          </span>
          <span className="font-sans">
            {loading
              ? tr('Syncing live listings...', 'Synchronisation...', 'جاري المزامنة...')
              : tr('live items available', 'articles disponibles', 'منتج متاح الآن')}
          </span>
        </span>

        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 border border-rose-500/35 px-3 py-1.5 text-xs font-semibold text-rose-500 dark:text-rose-300 hover:bg-rose-500 hover:text-white transition-colors rtl:tracking-normal"
          >
            <X className="w-3.5 h-3.5" />
            <span>
              {t('clearFilters')} (<span className="tabular-nums">{activeFilterCount}</span>)
            </span>
          </button>
        )}
      </div>

      {/* Center: Primary Discovery Sort Tabs (Horizontally scrollable on mobile) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 min-w-0">
        {sortOptions.map((opt) => {
          const Icon = opt.icon;
          const isActive = sort === opt.id;
          const isGeoSpin = opt.id === 'nearest' && locatingNearest;

          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectSort(opt.id)}
              aria-pressed={isActive}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition-all shrink-0 rtl:tracking-normal ${
                isActive
                  ? 'bg-gradient-to-r from-pink-500 to-orange-500 text-white shadow-lg shadow-pink-500/20 border border-transparent'
                  : 'bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:bg-slate-200/80 dark:hover:bg-white/10'
              }`}
            >
              {isGeoSpin ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Icon className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {/* End: Quick List Item CTA */}
      <Link
        to="/list-item"
        className="text-xs text-[#E84393] font-sans font-semibold hover:underline whitespace-nowrap shrink-0 self-start lg:self-auto rtl:tracking-normal"
      >
        + {tr('List your own item', 'Publier votre article', 'اعرض منتجك للكراء')}
      </Link>
    </div>
  );
};

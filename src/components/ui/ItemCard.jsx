import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bookmark, MapPin, ShieldCheck, ShoppingBag, Sparkles, Truck, Zap } from 'lucide-react';
import { SpotlightCard } from './SpotlightCard';
import { useLanguage } from '../../context/LanguageContext';
import { useFavorites } from '../../context/FavoritesContext';
import { CATEGORIES } from '../../utils/loopaLogic';

export function ItemCard({ item, compact = false }) {
  const { lang, tr } = useLanguage();
  const { isFavorite, toggleFavorite } = useFavorites();
  const bookmarked = isFavorite(item.id);

  const catObj = CATEGORIES.find((c) => c.id === item.category);
  const categoryLabel = catObj
    ? lang === 'fr'
      ? catObj.frLabel
      : lang === 'ar'
        ? catObj.arLabel
        : catObj.label
    : item.category;

  const conditionMap = {
    New: tr('New', 'Neuf', 'جديد'),
    Mint: tr('Mint', 'Comme neuf', 'ممتاز كالجديد'),
    Good: tr('Good', 'Bon état', 'حالة جيدة'),
    Fair: tr('Fair', 'Acceptable', 'مقبول'),
  };
  const conditionLabel = conditionMap[item.condition] || item.condition;

  const photo =
    Array.isArray(item.photos) && item.photos.length > 0
      ? item.photos[0]
      : 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=900&q=80';

  const discountPct = Number(item.last_minute_discount_pct || 0);
  const dailyPrice = Number(item.daily_price_mad || 0);
  const discountedPrice =
    discountPct > 0 ? Math.round(dailyPrice * (1 - discountPct / 100)) : dailyPrice;

  return (
    <motion.div layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
      <SpotlightCard className="h-full group" innerClassName="flex flex-col">
        {/* Warm Ivory Product Showcase Frame */}
        <div className={`relative m-2.5 rounded-2xl overflow-hidden bg-[#F6F4EE] ${compact ? 'aspect-[16/10]' : 'aspect-[4/3]'}`}>
          <img
            src={photo}
            alt={item.title}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />

          {/* Top Left Badges */}
          <div className="absolute top-2.5 start-2.5 flex flex-wrap items-center gap-1.5">
            {item.is_featured && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[10px] font-bold text-white shadow">
                <Sparkles className="w-3 h-3" /> {tr('Featured', 'En Vedette', 'مميز')}
              </span>
            )}
            {discountPct > 0 && (
              <span className="rounded-full bg-[#E84393] px-2.5 py-0.5 text-[10px] font-mono font-bold text-white shadow">
                -{discountPct}% {tr('Last Minute', 'Dernière Minute', 'اللحظة الأخيرة')}
              </span>
            )}
            {item.resell_enabled && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#090B10]/85 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-semibold text-amber-300 border border-amber-400/30">
                <ShoppingBag className="w-3 h-3" /> {tr('Resell', 'Achat', 'شراء دائم')}
              </span>
            )}
          </div>

          {/* Bookmark / Favorite Button */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleFavorite(item.id);
            }}
            aria-label={bookmarked ? tr('Remove from saved', 'Retirer des favoris', 'إزالة من المحفوظات') : tr('Save item', 'Enregistrer', 'حفظ')}
            className="absolute top-2.5 end-2.5 p-2 rounded-full bg-[#090B10]/70 backdrop-blur-md text-white border border-white/15 hover:bg-[#090B10] transition-colors"
          >
            <Bookmark className={`w-3.5 h-3.5 ${bookmarked ? 'fill-[#E84393] text-[#E84393]' : ''}`} />
          </button>

          {/* Bottom Quality Score & Instant Book */}
          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between">
            <span className="rounded-full bg-[#090B10]/80 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-mono font-semibold text-white border border-white/10">
              {tr('Quality', 'Qualité')} {item.quality_score || 95}/100
            </span>
            <div className="flex items-center gap-1">
              {item.instant_booking && (
                <span
                  title="Instant Booking"
                  className="p-1.5 rounded-full bg-emerald-500/90 text-white shadow"
                >
                  <Zap className="w-3 h-3" />
                </span>
              )}
              {item.delivery_available && (
                <span
                  title="LOOPA Delivery Available"
                  className="p-1.5 rounded-full bg-[#090B10]/80 text-white border border-white/15"
                >
                  <Truck className="w-3 h-3" />
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="px-4 pb-4 pt-1 flex-1 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 text-[#F97316] shrink-0" />
                {item.city} • {item.neighborhood}
              </span>
              {item.owner?.verified_owner && (
                <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" /> {tr('Verified', 'Vérifié')}
                </span>
              )}
            </div>

            <Link to={`/items/${item.id}`} className="block mt-1">
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white group-hover:text-[#E84393] transition-colors line-clamp-1">
                {item.title}
              </h3>
            </Link>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
              {categoryLabel} • {tr('Condition', 'État', 'الحالة')}: {conditionLabel}
            </p>
          </div>

          <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2">
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono font-bold text-lg text-slate-900 dark:text-white tabular-nums">
                  {discountedPrice} {tr('MAD', 'MAD', 'درهم')}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{tr('/day', '/jour')}</span>
                {discountPct > 0 && (
                  <span className="font-mono text-xs line-through text-slate-400">{dailyPrice}</span>
                )}
              </div>
              {item.resell_enabled && item.resell_price_mad ? (
                <p className="text-[10px] font-mono text-amber-500">
                  {tr('or Buy for', 'ou Acheter à')} {Number(item.resell_price_mad).toLocaleString()} MAD
                </p>
              ) : null}
            </div>

            <Link
              to={`/items/${item.id}`}
              className="rounded-xl bg-loop-gradient px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 active:scale-[0.97] transition-all"
            >
              {item.instant_booking ? tr('Instant Book', 'Réserver') : tr('View Item', 'Voir')}
            </Link>
          </div>
        </div>
      </SpotlightCard>
    </motion.div>
  );
}

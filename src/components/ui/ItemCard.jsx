import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bookmark, Clock, MapPin, ShieldCheck, ShoppingBag, Sparkles, Truck, Zap } from 'lucide-react';
import { SpotlightCard } from './SpotlightCard';
import { useLanguage } from '../../context/LanguageContext';
import { useFavorites } from '../../context/FavoritesContext';
import { CATEGORIES } from '../../utils/loopaLogic';

export const ItemCard = React.memo(function ItemCard({ item, compact = false }) {
  const navigate = useNavigate();
  const { lang, tr } = useLanguage();
  const { isFavorite, toggleFavorite } = useFavorites();
  const bookmarked = isFavorite(item.id);
  const itemUrl = `/items/${item.id}`;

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

  const freshnessInfo = React.useMemo(() => {
    if (!item?.created_at) return null;
    const createdMs = new Date(item.created_at).getTime();
    if (Number.isNaN(createdMs)) return null;
    const diffMs = Math.max(0, Date.now() - createdMs);
    const diffHours = diffMs / 3600000;
    if (diffHours > 72) return null;

    let relativeLabel = '';
    if (diffHours < 1) {
      const mins = Math.max(1, Math.floor(diffMs / 60000));
      relativeLabel = tr(`${mins}m ago`, `il y a ${mins} min`, `منذ ${mins} د`);
    } else if (diffHours < 24) {
      const hrs = Math.floor(diffHours);
      relativeLabel = tr(
        `${hrs}h ago`,
        `il y a ${hrs} h`,
        hrs === 1 ? 'منذ ساعة' : hrs === 2 ? 'منذ ساعتين' : `منذ ${hrs} س`
      );
    } else {
      const days = Math.floor(diffHours / 24);
      relativeLabel = tr(
        `${days}d ago`,
        `il y a ${days} j`,
        days === 1 ? 'منذ يوم' : days === 2 ? 'منذ يومين' : `منذ ${days} أيام`
      );
    }

    return {
      isNew: true,
      relativeLabel,
    };
  }, [item?.created_at, tr]);

  const handleCardKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      navigate(itemUrl);
    }
  };

  return (
    <div className="loopa-card-cv flex flex-col">
      <SpotlightCard
        role="link"
        tabIndex={0}
        aria-label={item.title}
        onClick={() => navigate(itemUrl)}
        onKeyDown={handleCardKeyDown}
        className="flex-1 h-full group cursor-pointer hover:border-[#E84393]/45 focus:outline-none focus:ring-2 focus:ring-[#E84393]/50"
        innerClassName="flex flex-col"
      >
        {/* Warm Ivory Product Showcase Frame */}
        <div className={`relative m-2.5 rounded-2xl overflow-hidden bg-[#F6F4EE] ${compact ? 'aspect-[16/10]' : 'aspect-[4/3]'}`}>
          <img
            src={photo}
            alt={item.title}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />

          {/* Top Left Badges */}
          <div className="absolute top-2.5 start-2.5 flex flex-wrap items-center gap-1.5 max-w-[calc(100%-3.5rem)]">
            {freshnessInfo?.isNew && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/95 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-md shadow-emerald-500/30 border border-white/20">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                {tr('NEW', 'NOUVEAU', 'جديد • NEW')}
              </span>
            )}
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
              <span className="inline-flex items-center gap-1 rounded-full bg-[#090B10]/90 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300 border border-amber-400/30">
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
            className="absolute top-2.5 end-2.5 p-2 rounded-full bg-[#090B10]/85 text-white border border-white/15 hover:bg-[#090B10] transition-colors"
          >
            <Bookmark className={`w-3.5 h-3.5 ${bookmarked ? 'fill-[#E84393] text-[#E84393]' : ''}`} />
          </button>

          {/* Bottom Quality Score & Instant Book */}
          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between">
            <span className="rounded-full bg-[#090B10]/85 px-2.5 py-0.5 text-[10px] font-mono font-semibold text-white border border-white/10">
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
                {item.distance_km != null && (
                  <span className="ms-1 text-[10px] font-mono text-emerald-500">
                    ({Number(item.distance_km).toFixed(1)} km)
                  </span>
                )}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {freshnessInfo && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-500 font-semibold">
                    <Clock className="w-3 h-3" /> {freshnessInfo.relativeLabel}
                  </span>
                )}
                {item.owner?.verified_owner && (
                  <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" /> {tr('Verified', 'Vérifié')}
                  </span>
                )}
              </div>
            </div>

            <Link to={itemUrl} onClick={(e) => e.stopPropagation()} className="block mt-1">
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
              to={itemUrl}
              onClick={(e) => e.stopPropagation()}
              className="rounded-xl bg-loop-gradient px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 active:scale-[0.97] transition-[opacity,transform]"
            >
              {item.instant_booking ? tr('Instant Book', 'Réserver') : tr('View Item', 'Voir')}
            </Link>
          </div>
        </div>
      </SpotlightCard>
    </div>
  );
});

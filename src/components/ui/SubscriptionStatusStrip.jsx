import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Crown, Package, PauseCircle, Sparkles } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { SpotlightCard } from './SpotlightCard';
import { LOOPA_MEMBERSHIP, SUBSCRIPTION_PACKS, getMembershipDisplay, getPackDisplay } from '../../utils/loopaLogic';

export function useUserSubscriptions(userId, enabled = true) {
  const [subs, setSubs] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!enabled || !isSupabaseConfigured || !supabase || !userId) {
        if (active) setSubs([]);
        return;
      }
      setLoading(true);
      const { data } = await supabase
        .from('subscriptions')
        .select('id, pack_type, name, status, monthly_price_mad, included_items, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (active) {
        setSubs(Array.isArray(data) ? data : []);
        setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [userId, enabled]);

  return { subs, loading };
}

function formatShortDate(iso, lang) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const locale = lang === 'ar' ? 'ar-MA' : lang === 'fr' ? 'fr-MA' : 'en-US';
  return dt.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function MembershipStatusPill({ active, to = '/packs' }) {
  const { tr } = useLanguage();
  if (!active) return null;

  const pill = (
    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#E84393]/15 to-[#F97316]/15 border border-[#E84393]/35 px-2.5 py-0.5 text-[11px] font-bold text-[#E84393] dark:text-amber-300 whitespace-nowrap">
      <Crown className="w-3 h-3 text-[#F97316]" />
      {tr('LOOPA Plus Member', 'Membre LOOPA Plus', 'عضوية LOOPA بلس')}
    </span>
  );

  return to ? (
    <Link to={to} className="inline-flex hover:brightness-110 transition-opacity">
      {pill}
    </Link>
  ) : (
    pill
  );
}

export function SubscriptionReferenceCard({
  variant = 'compact', // 'compact' | 'panel'
  subsOverride = null,
  hideManageLink = false,
}) {
  const { user, profile } = useAuth();
  const { lang, tr } = useLanguage();

  const shouldFetch = subsOverride === null;
  const { subs: fetchedSubs, loading } = useUserSubscriptions(user?.id, shouldFetch);
  const subs = subsOverride ?? fetchedSubs;

  const membershipSub = useMemo(
    () => subs.find((s) => s.pack_type === 'membership_plus'),
    [subs]
  );
  const gearSubs = useMemo(
    () => subs.filter((s) => s.pack_type !== 'membership_plus'),
    [subs]
  );

  const membershipActive =
    profile?.membership_tier === 'plus' || membershipSub?.status === 'active';
  const activeGearSub = gearSubs.find((s) => s.status === 'active') || null;
  const pausedGearSubs = gearSubs.filter((s) => s.status === 'paused');
  const displayGearSub = activeGearSub || pausedGearSubs[0] || null;

  const memberRefId = String(user?.id || 'LP-0000').slice(0, 8).toUpperCase();
  const membershipDisplay = getMembershipDisplay(LOOPA_MEMBERSHIP, lang);

  const resolvePackTitle = (sub) => {
    if (!sub) return '';
    const catalog = SUBSCRIPTION_PACKS.find((p) => p.id === sub.pack_type);
    if (catalog) return getPackDisplay(catalog, lang).displayName;
    return sub.name || sub.pack_type;
  };

  if (!user) return null;

  if (variant === 'panel') {
    return (
      <SpotlightCard
        innerClassName="p-6 space-y-4"
        spotlightColor={membershipActive ? 'rgba(245, 158, 11, 0.16)' : 'rgba(232, 67, 147, 0.12)'}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-bold text-base flex items-center gap-2 text-slate-900 dark:text-white">
            <Crown className="w-4 h-4 text-[#F97316]" />
            {tr('Membership & Active Packs', 'Abonnement & Packs Actifs', 'العضوية والباقات النشطة')}
          </h2>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase ${
              membershipActive
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                : 'bg-slate-200/70 dark:bg-white/10 border-slate-300 dark:border-white/15 text-slate-500 dark:text-slate-300'
            }`}
          >
            {membershipActive ? tr('Plus Active', 'Plus Actif', 'بلس مفعل') : tr('Standard', 'Standard', 'عادي')}
          </span>
        </div>

        {/* Member Ref + Plan summary */}
        <div className="rounded-2xl bg-slate-100/90 dark:bg-[#0D1017]/90 border border-slate-200/80 dark:border-white/10 p-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">
              {tr('Membership Tier', 'Niveau d’abonnement', 'مستوى العضوية')}
            </span>
            <span className="font-display font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              {membershipActive ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  {membershipDisplay.displayName}
                </>
              ) : (
                tr('Standard (Free)', 'Standard (Gratuit)', 'العضوية المجانية')
              )}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">
              {tr('Member Reference ID', 'Référence Membre', 'مرجع العضوية')}
            </span>
            <span dir="ltr" className="font-mono font-bold text-slate-800 dark:text-slate-200">
              ID {memberRefId}
            </span>
          </div>

          {membershipSub?.created_at && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">
                {tr('Subscribed Since', 'Abonné depuis', 'تاريخ التفعيل')}
              </span>
              <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                {formatShortDate(membershipSub.created_at, lang)}
              </span>
            </div>
          )}

          {membershipActive && (
            <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex flex-wrap gap-1.5 text-[10px] font-semibold">
              <span className="rounded-full bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 px-2 py-0.5">
                {tr('15% Fee Off', '-15% Frais', 'خصم 15%')}
              </span>
              <span className="rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 px-2 py-0.5">
                {tr('2× LOOPA Points', '2× Points LOOPA', 'نقاط مضاعفة 2×')}
              </span>
              <span className="rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-300 px-2 py-0.5">
                {tr('2 Free Deliveries/mo', '2 Livraisons/mois', '2 توصيلات مجانية/شهر')}
              </span>
            </div>
          )}
        </div>

        {/* Gear Packs Summary */}
        <div className="space-y-2">
          <p className="text-[11px] font-mono uppercase text-slate-500 dark:text-slate-400">
            {tr('Curated Gear Packs', 'Packs Matériel', 'باقات المعدات')}
          </p>
          {loading ? (
            <p className="text-xs text-slate-400">{tr('Checking subscriptions...', 'Vérification...', 'جاري التحقق...')}</p>
          ) : gearSubs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr('No monthly gear pack activated yet.', 'Aucun pack matériel actif pour le moment.', 'لم تقم بتفعيل أي باقة معدات شهرية بعد.')}
            </p>
          ) : (
            <div className="space-y-2">
              {gearSubs.map((sub) => {
                const isActive = sub.status === 'active';
                return (
                  <div
                    key={sub.id}
                    className="rounded-xl bg-slate-100/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {resolvePackTitle(sub)}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {Number(sub.monthly_price_mad || 0)} {tr('MAD/mo', 'MAD/mois', 'درهم/شهر')}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold uppercase ${
                        isActive
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      {isActive ? <CheckCircle2 className="w-3 h-3" /> : <PauseCircle className="w-3 h-3" />}
                      {isActive ? tr('Active', 'Actif', 'نشط') : tr('Paused', 'En pause', 'متوقف')}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <Link
          to="/packs"
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E84393]/15 to-[#F97316]/15 border border-[#E84393]/35 py-2.5 text-xs font-bold text-[#E84393] dark:text-amber-300 hover:brightness-110 transition-opacity"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {membershipActive || gearSubs.length > 0
            ? tr('Manage Membership & Packs', 'Gérer Abonnement & Packs', 'إدارة العضوية والباقات')
            : tr('Upgrade to LOOPA Plus & Packs', 'Découvrir LOOPA Plus & Packs', 'ترقية إلى LOOPA بلس والباقات')}
          <ArrowRight className="w-3.5 h-3.5 rtl-flip" />
        </Link>
      </SpotlightCard>
    );
  }

  // Compact banner strip for Dashboard & Packs overview
  return (
    <SpotlightCard
      innerClassName="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      spotlightColor={membershipActive ? 'rgba(245, 158, 11, 0.14)' : 'rgba(232, 67, 147, 0.12)'}
    >
      <div className="flex flex-wrap items-center gap-4 min-w-0">
        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#E84393]/20 to-[#F97316]/20 border border-[#E84393]/30 flex items-center justify-center shrink-0">
          <Crown className="w-5 h-5 text-[#F97316]" />
        </div>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono uppercase text-slate-500 dark:text-slate-400">
              {tr('Your Plan & Packs', 'Votre Abonnement & Packs', 'اشتراكك وباقاتك')}
            </span>
            <span
              dir="ltr"
              className="rounded-full bg-slate-200/80 dark:bg-white/10 px-2 py-0.5 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-300"
            >
              ID {memberRefId}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {membershipActive ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-bold text-emerald-500 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {membershipDisplay.displayName} • {tr('Active', 'Actif', 'مفعل')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 px-3 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {tr('Standard Account (No Plus)', 'Compte Standard', 'حساب عادي (بدون بلس)')}
              </span>
            )}

            {displayGearSub ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                  displayGearSub.status === 'active'
                    ? 'bg-[#E84393]/15 border-[#E84393]/35 text-[#E84393] dark:text-pink-300'
                    : 'bg-amber-500/15 border-amber-500/30 text-amber-500 dark:text-amber-300'
                }`}
              >
                <Package className="w-3.5 h-3.5 shrink-0" />
                {resolvePackTitle(displayGearSub)} •{' '}
                {displayGearSub.status === 'active'
                  ? tr('Active', 'Actif', 'نشط')
                  : tr('Paused', 'En pause', 'متوقف')}
              </span>
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {tr('No active gear pack', 'Aucun pack matériel actif', 'لا توجد باقة معدات نشطة')}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
        {membershipActive && (
          <div className="hidden xl:flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-300">
            <span className="rounded-full glass-pill px-2.5 py-1">-15% {tr('Fee', 'Frais', 'عمولة')}</span>
            <span className="rounded-full glass-pill px-2.5 py-1">2× PTS</span>
            <span className="rounded-full glass-pill px-2.5 py-1">{tr('2 Free Deliveries', '2 Livraisons', '2 توصيلات مجانية')}</span>
          </div>
        )}
        {!hideManageLink && (
          <Link
            to="/packs"
            className="inline-flex items-center gap-1.5 rounded-full bg-loop-gradient px-4 py-2 text-xs font-bold text-white shadow-glow hover:brightness-110 transition-opacity whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {membershipActive || gearSubs.length > 0
              ? tr('View & Manage Plans', 'Gérer mes Packs', 'عرض وإدارة الباقات')
              : tr('Explore Plus & Packs', 'Voir Plus & Packs', 'استكشف بلس والباقات')}
            <ArrowRight className="w-3.5 h-3.5 rtl-flip" />
          </Link>
        )}
      </div>
    </SpotlightCard>
  );
}

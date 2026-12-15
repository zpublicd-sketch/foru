import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, CreditCard, PauseCircle, PlayCircle, Plus, Sparkles, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { ZelligePattern } from '../components/ui/ZelligePattern';
import { MetallicCard } from '../components/ui/MetallicCard';
import { SlideOverDrawer } from '../components/ui/SlideOverDrawer';
import { SubscriptionReferenceCard } from '../components/ui/SubscriptionStatusStrip';
import { LOOPA_MEMBERSHIP, SUBSCRIPTION_PACKS, getMembershipDisplay, getPackDisplay } from '../utils/loopaLogic';
import { topUpWallet } from '../utils/walletHelpers';

export function SubscriptionsPage() {
  const { user, profile, refreshProfile } = useAuth();
  const { addToast } = useToast();
  const { lang, tr } = useLanguage();
  const navigate = useNavigate();
  const membershipDisplay = getMembershipDisplay(LOOPA_MEMBERSHIP, lang);

  const [subs, setSubs] = useState([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [busyPack, setBusyPack] = useState('');
  const [pendingPack, setPendingPack] = useState(null);
  const [recharging, setRecharging] = useState(false);

  const loadSubscriptions = async () => {
    if (!supabase || !user?.id) return;
    setLoadingSubs(true);
    const { data } = await supabase
      .from('subscriptions')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    setSubs(data || []);
    setLoadingSubs(false);
  };

  useEffect(() => {
    loadSubscriptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const activeGearSub = subs.find((s) => s.pack_type !== 'membership_plus' && s.status === 'active');
  const membershipActive =
    profile?.membership_tier === 'plus' ||
    subs.some((s) => s.pack_type === 'membership_plus' && s.status === 'active');
  const walletSolde = Number(profile?.wallet_balance_mad || 0);

  const openCheckoutDrawer = (packId, name, priceMad, includedItems = []) => {
    if (!user) {
      navigate('/auth', { state: { from: '/packs' } });
      return;
    }
    if (packId === 'membership_plus' && membershipActive) {
      addToast({ title: 'LOOPA Membership Plus is already active', type: 'info' });
      return;
    }
    setPendingPack({ id: packId, name, priceMad: Number(priceMad), includedItems });
  };

  const handleQuickRecharge = async (amountMad) => {
    if (!user?.id || recharging) return;
    setRecharging(true);
    const res = await topUpWallet({
      userId: user.id,
      currentBalance: walletSolde,
      amountMad,
      methodLabel: 'Quick CMI Top-Up',
    });
    setRecharging(false);
    if (!res.ok) {
      addToast({ title: 'Recharge failed', description: res.error, type: 'error' });
      return;
    }
    await refreshProfile();
    addToast({
      title: `Added +${res.added} MAD to your Wallet`,
      description: `Available Solde: ${res.newBalance} MAD`,
      type: 'success',
    });
  };

  const handleConfirmPayAndActivate = async () => {
    if (!user || !supabase || !pendingPack || busyPack) return;

    const { id: packId, name, priceMad, includedItems } = pendingPack;
    if (walletSolde < priceMad) {
      addToast({
        title: 'Insufficient Wallet Solde',
        description: `You need ${(priceMad - walletSolde).toFixed(2)} MAD more. Use Quick Recharge below.`,
        type: 'error',
      });
      return;
    }

    setBusyPack(packId);

    const isGearPack = packId !== 'membership_plus';
    const switchingFromOther = isGearPack && activeGearSub && activeGearSub.pack_type !== packId;

    const { data: rpcRes, error: rpcErr } = await supabase.rpc('activate_pack_with_wallet', {
      p_pack_type: packId,
      p_name: name,
      p_price_mad: priceMad,
      p_included_items: includedItems,
    });

    if (rpcErr || !rpcRes?.ok) {
      setBusyPack('');
      addToast({
        title: 'Payment failed',
        description: rpcErr?.message || rpcRes?.error || 'Could not activate pack.',
        type: 'error',
      });
      return;
    }

    await refreshProfile();
    await loadSubscriptions();
    setBusyPack('');
    setPendingPack(null);
    addToast({
      title: switchingFromOther ? `${name} Switched & Activated!` : `${name} Activated!`,
      description: `Paid ${priceMad} MAD from Wallet Solde • +80 Bonus Points.`,
      type: 'success',
    });
  };

  const handleTogglePause = async (sub) => {
    if (!supabase || busyPack) return;
    setBusyPack(sub.pack_type);
    const nextStatus = sub.status === 'active' ? 'paused' : 'active';

    if (nextStatus === 'active' && sub.pack_type !== 'membership_plus') {
      await supabase
        .from('subscriptions')
        .update({ status: 'paused' })
        .eq('user_id', user.id)
        .neq('pack_type', 'membership_plus')
        .neq('id', sub.id)
        .eq('status', 'active');
    }

    await supabase.from('subscriptions').update({ status: nextStatus }).eq('id', sub.id);
    await loadSubscriptions();
    setBusyPack('');
    addToast({
      title: nextStatus === 'active' ? 'Pack Activated!' : 'Pack Paused',
      description: nextStatus === 'active' ? 'Any previous gear pack was paused automatically.' : '',
      type: 'info',
    });
  };

  const shortfallMad = pendingPack ? Math.max(0, Math.ceil(pendingPack.priceMad - walletSolde)) : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
      <div className="text-center max-w-2xl mx-auto space-y-2">
        <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#F97316]">
          {tr('LOOPA Membership & Curated Gear Packs', 'Abonnements & Packs LOOPA')}
        </p>
        <h1 className="font-display font-extrabold text-3xl sm:text-5xl tracking-[-0.03em] text-slate-900 dark:text-white">
          {tr('Subscribe to Access. Never Ownership.', 'Abonnez-vous à l’Usage. Jamais à l’Achat.')}
        </h1>
        {user && (
          <div className="pt-2 inline-flex items-center gap-2 rounded-full glass-pill px-4 py-1.5 text-xs">
            <Wallet className="w-3.5 h-3.5 text-emerald-400" />
            <span>{tr('Your Wallet Solde:', 'Votre Solde :')}</span>
            <strong className="font-mono text-emerald-400">{walletSolde.toFixed(2)} MAD</strong>
            <Link to="/dashboard?tab=wallet" className="text-[#E84393] font-semibold hover:underline ms-1">
              + {tr('Recharge', 'Recharger')}
            </Link>
          </div>
        )}
      </div>

      {/* Active Plan & Packs Reference Strip (shown when user has an active sub or pack) */}
      {user && (membershipActive || subs.length > 0) && (
        <SubscriptionReferenceCard variant="compact" subsOverride={subs} hideManageLink />
      )}

      {/* Membership + 3D Metallic Card Preview */}
      <SpotlightCard innerClassName="p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center relative">
        <ZelligePattern position="top-right" className="w-48 h-48 text-[#E84393] dark:text-amber-300 opacity-[0.08] dark:opacity-[0.06]" />
        <div className="lg:col-span-6 space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-xs font-mono font-semibold text-amber-700 dark:text-amber-400">
            <Sparkles className="w-3.5 h-3.5" /> {membershipDisplay.displayName}
          </span>
          <h2 className="font-display font-extrabold text-3xl text-slate-900 dark:text-white">
            {LOOPA_MEMBERSHIP.monthlyPriceMad} {tr('MAD', 'MAD', 'درهم')} <span className="text-sm font-normal text-slate-400">/ {tr('month', 'mois', 'شهر')}</span>
          </h2>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
            {membershipDisplay.displayPerks.map((perk) => (
              <li key={perk} className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> {perk}
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={membershipActive || busyPack === LOOPA_MEMBERSHIP.id}
            onClick={() =>
              openCheckoutDrawer(LOOPA_MEMBERSHIP.id, membershipDisplay.displayName, LOOPA_MEMBERSHIP.monthlyPriceMad, [])
            }
            className="btn-loop-primary rounded-full bg-loop-gradient px-6 py-3 text-xs font-bold text-white shadow-glow disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {membershipActive
              ? tr('Membership Active ✓', 'Abonnement Actif ✓', 'العضوية مفعلة ✓')
              : tr(
                  `Activate LOOPA Plus (${LOOPA_MEMBERSHIP.monthlyPriceMad} MAD)`,
                  `Activer LOOPA Plus (${LOOPA_MEMBERSHIP.monthlyPriceMad} MAD)`,
                  `تفعيل LOOPA بلس (${LOOPA_MEMBERSHIP.monthlyPriceMad} درهم)`
                )}
          </button>
        </div>

        <div className="lg:col-span-6">
          <MetallicCard
            fullName={profile?.full_name || 'LOOPA Plus Member'}
            city={profile?.city || 'Casablanca'}
            tier="plus"
            verifiedOwner={Boolean(profile?.verified_owner)}
            points={profile?.loopa_points || 640}
            userId={user?.id || 'LP-PLUS'}
            className="max-w-lg mx-auto lg:max-w-none"
          />
        </div>
      </SpotlightCard>

      {/* 4 Subscription Packs */}
      {loadingSubs && (
        <p className="text-center text-xs font-mono text-slate-400 animate-pulse">
          Syncing your active subscription packs...
        </p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {SUBSCRIPTION_PACKS.map((pack) => {
          const userSub = subs.find((s) => s.pack_type === pack.id);
          const packDisplay = getPackDisplay(pack, lang);
          return (
            <SpotlightCard key={pack.id} className="h-full" innerClassName="p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[#F6F4EE] dark:bg-amber-500/15 border border-slate-200 dark:border-amber-400/25 text-[#0F172A] dark:text-amber-300 px-3 py-1 text-xs font-bold">
                    {packDisplay.displayBadge}
                  </span>
                  <span className="font-mono text-2xl font-extrabold text-[#E84393]">
                    {pack.monthlyPriceMad} {tr('MAD', 'MAD', 'درهم')}<span className="text-xs font-normal text-slate-400">/{tr('mo', 'mois', 'شهر')}</span>
                  </span>
                </div>

                <h3 className="mt-4 font-display font-bold text-2xl text-slate-900 dark:text-white">{packDisplay.displayName}</h3>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{packDisplay.displayDescription}</p>

                <div className="mt-4 rounded-2xl bg-[#F6F4EE] dark:bg-white/5 border border-slate-200/70 dark:border-white/10 text-[#0F172A] dark:text-slate-100 p-4">
                  <p className="text-[11px] font-mono uppercase text-slate-500 dark:text-slate-400 mb-2">{tr('Included Curated Gear', 'Équipement Inclus', 'المعدات المشمولة')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {packDisplay.displayItems.map((item) => (
                      <span
                        key={item}
                        className="rounded-full bg-white dark:bg-[#090B10] border border-slate-200/70 dark:border-white/10 text-slate-800 dark:text-slate-200 px-2.5 py-1 text-[11px] font-semibold shadow-sm"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>

                <ul className="mt-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {packDisplay.displayPerks.map((p) => (
                    <li key={p} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> {p}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
                {userSub ? (
                  <>
                    <span
                      className={`text-xs font-mono font-bold uppercase ${
                        userSub.status === 'active' ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {tr('Status:', 'Statut :', 'الحالة:')} {userSub.status}
                    </span>
                    <button
                      type="button"
                      disabled={busyPack === pack.id}
                      onClick={() => handleTogglePause(userSub)}
                      className="inline-flex items-center gap-1.5 rounded-full glass-pill px-4 py-2 text-xs font-bold disabled:opacity-50"
                    >
                      {userSub.status === 'active' ? (
                        <>
                          <PauseCircle className="w-4 h-4 text-amber-400" /> {tr('Pause Pack', 'Mettre en Pause', 'إيقاف مؤقت')}
                        </>
                      ) : (
                        <>
                          <PlayCircle className="w-4 h-4 text-emerald-400" />{' '}
                          {activeGearSub
                            ? tr('Switch & Resume', 'Changer & Reprendre', 'تبديل واستئناف')
                            : tr('Resume Pack', 'Reprendre', 'استئناف الباقة')}
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busyPack === pack.id}
                    onClick={() => openCheckoutDrawer(pack.id, packDisplay.displayName, pack.monthlyPriceMad, pack.items)}
                    className="w-full rounded-xl bg-loop-gradient py-3 text-xs font-bold text-white shadow-glow hover:opacity-95 disabled:opacity-50"
                  >
                    {activeGearSub
                      ? `${tr('Switch to', 'Passer à', 'التبديل إلى')} ${packDisplay.displayName}`
                      : `${tr('Subscribe to', 'S’abonner à', 'اشترك في')} ${packDisplay.displayName}`}
                  </button>
                )}
              </div>
            </SpotlightCard>
          );
        })}
      </div>

      {/* Confirm & Pay with Wallet Solde Drawer */}
      <SlideOverDrawer
        open={Boolean(pendingPack)}
        onClose={() => setPendingPack(null)}
        title="Confirm Subscription & Pay with Solde"
        subtitle="Review your Wallet balance before activating"
        widthClass="max-w-md"
      >
        {pendingPack && (
          <div className="space-y-5">
            <div className="rounded-2xl bg-slate-100 dark:bg-[#171A23] border border-slate-200 dark:border-white/10 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Selected Plan</span>
                <span className="font-display font-bold text-sm">{pendingPack.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Monthly Price</span>
                <span className="font-mono font-bold text-[#E84393]">{pendingPack.priceMad} MAD</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Your Wallet Solde</span>
                <span className={`font-mono font-bold ${shortfallMad > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {walletSolde.toFixed(2)} MAD
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex justify-between font-bold">
                <span>Remaining Solde After Pay</span>
                <span className="font-mono">
                  {shortfallMad > 0 ? 'Insufficient' : `${(walletSolde - pendingPack.priceMad).toFixed(2)} MAD`}
                </span>
              </div>
            </div>

            {pendingPack.id !== 'membership_plus' && activeGearSub && (
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-amber-600 dark:text-amber-300">
                Your current active gear pack (<strong>{activeGearSub.pack_type}</strong>) will be paused automatically so only 1 gear pack is active.
              </div>
            )}

            {shortfallMad > 0 ? (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 space-y-3">
                <div className="flex items-start gap-2 text-xs text-rose-400">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Insufficient Solde! You need at least <strong>{shortfallMad} MAD</strong> more in your wallet to activate {pendingPack.name}.
                  </span>
                </div>
                <p className="text-[11px] font-mono uppercase text-slate-400 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-emerald-400" /> Quick Recharge Solde (Instant)
                </p>
                <div className="flex flex-wrap gap-2">
                  {[Math.max(20, shortfallMad), 200, 500].map((amt, idx) => (
                    <button
                      key={`${amt}-${idx}`}
                      type="button"
                      disabled={recharging}
                      onClick={() => handleQuickRecharge(amt)}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                    >
                      <Plus className="w-3 h-3" /> {recharging ? 'Adding...' : `+${amt} MAD`}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={busyPack === pendingPack.id}
                onClick={handleConfirmPayAndActivate}
                className="w-full rounded-xl bg-loop-gradient py-3.5 text-xs font-bold text-white shadow-glow hover:opacity-95 disabled:opacity-50"
              >
                {busyPack === pendingPack.id
                  ? 'Processing Payment...'
                  : `Confirm & Pay ${pendingPack.priceMad} MAD from Wallet`}
              </button>
            )}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}

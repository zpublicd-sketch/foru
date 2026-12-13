import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRightLeft,
  ArrowUpRight,
  Check,
  Coins,
  Copy,
  CreditCard,
  Landmark,
  Leaf,
  Loader2,
  Plus,
  QrCode,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { MetallicCard } from '../components/ui/MetallicCard';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { ModernSelect } from '../components/ui/ModernSelect';
import { ModernNumberInput } from '../components/ui/ModernNumberInput';
import { POINTS_PER_MAD } from '../utils/loopaLogic';
import { topUpWallet } from '../utils/walletHelpers';

export function WalletPage({ embedded = false }) {
  const { user, profile, refreshProfile } = useAuth();
  const { tr } = useLanguage();
  const { addToast } = useToast();

  const userPoints = Number(profile?.loopa_points || 0);
  const availableBalance = Number(profile?.wallet_balance_mad || 0);
  const shortMemberId = String(user?.id || 'LP-0000').slice(0, 8).toUpperCase();
  const madUnit = tr('MAD', 'MAD', 'درهم');

  const [transactions, setTransactions] = useState([]);
  const [filterType, setFilterType] = useState('all');
  const [pointsToConvert, setPointsToConvert] = useState(() => {
    const maxMult = Math.floor(Number(profile?.loopa_points || 0) / POINTS_PER_MAD) * POINTS_PER_MAD;
    return maxMult >= POINTS_PER_MAD ? maxMult : POINTS_PER_MAD;
  });
  const [converting, setConverting] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState(200);
  const [topUpMethod, setTopUpMethod] = useState('CMI Bank Card');
  const [toppingUp, setToppingUp] = useState(false);

  const [copiedId, setCopiedId] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState(100);
  const [withdrawRib, setWithdrawRib] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);

  useEffect(() => {
    const maxMult = Math.floor(userPoints / POINTS_PER_MAD) * POINTS_PER_MAD;
    setPointsToConvert(maxMult >= POINTS_PER_MAD ? maxMult : POINTS_PER_MAD);
  }, [userPoints]);

  useEffect(() => {
    if (availableBalance > 0) {
      setWithdrawAmount(Math.min(500, Math.floor(availableBalance)));
    }
  }, [availableBalance]);

  const loadTransactions = async () => {
    if (!supabase || !user?.id) return;
    const { data } = await supabase
      .from('transactions')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    setTransactions(data || []);
  };

  useEffect(() => {
    loadTransactions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleCopyMemberId = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shortMemberId);
      }
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
      addToast({
        title: tr('Copied!', 'Copié !', 'تم النسخ!'),
        description: `ID ${shortMemberId}`,
        type: 'success',
      });
    } catch {
      addToast({
        title: tr('Copy failed', 'Échec de copie', 'تعذر النسخ'),
        type: 'error',
      });
    }
  };

  const handleTopUp = async (e) => {
    e.preventDefault();
    const numericAmount = Number(topUpAmount || 0);
    if (!user?.id || toppingUp) return;
    if (!Number.isFinite(numericAmount) || numericAmount < 20 || numericAmount > 50000) {
      addToast({
        title: tr('Invalid top-up amount', 'Montant de rechargement invalide', 'مبلغ الشحن غير صالح'),
        description: tr(
          'Enter an amount between 20 MAD and 50,000 MAD.',
          'Entrez un montant entre 20 MAD et 50 000 MAD.',
          'أدخل مبلغاً بين 20 درهم و 50,000 درهم.'
        ),
        type: 'error',
      });
      return;
    }

    setToppingUp(true);
    const res = await topUpWallet({
      userId: user.id,
      currentBalance: availableBalance,
      amountMad: numericAmount,
      methodLabel: topUpMethod,
    });
    setToppingUp(false);

    if (!res.ok) {
      addToast({
        title: tr('Recharge failed', 'Échec du rechargement', 'فشل الشحن'),
        description: res.error,
        type: 'error',
      });
      return;
    }

    await refreshProfile();
    await loadTransactions();
    addToast({
      title: tr(
        `Wallet Recharged (+${res.added} MAD)!`,
        `Portefeuille rechargé (+${res.added} MAD) !`,
        `تم شحن المحفظة (+${res.added} درهم)!`
      ),
      description: tr(
        `New balance: ${res.newBalance} MAD`,
        `Nouveau solde : ${res.newBalance} MAD`,
        `الرصيد الجديد: ${res.newBalance} درهم`
      ),
      type: 'success',
    });
  };

  const handleConvertPoints = async (e) => {
    e.preventDefault();
    if (!supabase) return;
    const pts = Number(pointsToConvert);
    if (!Number.isInteger(pts) || pts < POINTS_PER_MAD || pts % POINTS_PER_MAD !== 0) {
      addToast({
        title: tr('Invalid points amount', 'Montant de points invalide', 'عدد نقاط غير صالح'),
        description: tr(
          'Enter a multiple of 8 (8 Points = 1 MAD).',
          'Entrez un multiple de 8 (8 Points = 1 MAD).',
          'أدخل مضاعفات الرقم 8 (8 نقاط = 1 درهم).'
        ),
        type: 'error',
      });
      return;
    }
    if (pts > userPoints) {
      addToast({
        title: tr('Insufficient LOOPA Points', 'Points LOOPA insuffisants', 'نقاط LOOPA غير كافية'),
        type: 'error',
      });
      return;
    }

    setConverting(true);
    const { data, error } = await supabase.rpc('convert_loopa_points', {
      p_points: pts,
    });
    setConverting(false);

    if (error || !data?.ok) {
      addToast({
        title: tr('Conversion failed', 'Échec de conversion', 'فشل التحويل'),
        description: error?.message || data?.error || tr('Ensure points are a multiple of 8.', 'Vérifiez que c’est un multiple de 8.', 'تأكد أن النقاط من مضاعفات 8.'),
        type: 'error',
      });
      return;
    }

    await refreshProfile();
    await loadTransactions();
    addToast({
      title: tr(
        `Converted ${pts} Points!`,
        `${pts} Points convertis !`,
        `تم تحويل ${pts} نقطة!`
      ),
      description: tr(
        `+${data.mad_added} MAD credited to your LOOPA Wallet.`,
        `+${data.mad_added} MAD crédités sur votre Portefeuille LOOPA.`,
        `تمت إضافة +${data.mad_added} درهم إلى محفظتك.`
      ),
      type: 'success',
    });
  };

  const handleWithdrawSubmit = async (e) => {
    e.preventDefault();
    if (!supabase || !user?.id || withdrawing) return;
    const amt = Number(withdrawAmount || 0);
    if (!Number.isFinite(amt) || amt < 50 || amt > availableBalance) {
      addToast({
        title: tr('Invalid withdrawal amount', 'Montant de retrait invalide', 'مبلغ السحب غير صالح'),
        description: tr(
          'Enter an amount between 50 MAD and your available balance.',
          'Entrez un montant entre 50 MAD et votre solde disponible.',
          'أدخل مبلغاً بين 50 درهم ورصيدك المتاح.'
        ),
        type: 'error',
      });
      return;
    }

    setWithdrawing(true);
    const { data, error } = await supabase.rpc('request_wallet_payout', {
      p_amount_mad: amt,
      p_rib_label: withdrawRib.trim() || 'Moroccan Bank Transfer (RIB)',
    });
    setWithdrawing(false);

    if (error || !data?.ok) {
      addToast({
        title: tr('Withdrawal failed', 'Échec du retrait', 'فشل طلب السحب'),
        description: error?.message || data?.error || tr('Unable to process payout.', 'Impossible de traiter le retrait.', 'تعذر تنفيذ السحب.'),
        type: 'error',
      });
      return;
    }

    setWithdrawModalOpen(false);
    setWithdrawRib('');
    await refreshProfile();
    await loadTransactions();
    addToast({
      title: tr(
        `Payout initiated (${amt} MAD)`,
        `Retrait envoyé (${amt} MAD)`,
        `تم إرسال طلب السحب (${amt} درهم)`
      ),
      description: tr(
        `Remaining balance: ${data.new_balance} MAD`,
        `Solde restant : ${data.new_balance} MAD`,
        `الرصيد المتبقي: ${data.new_balance} درهم`
      ),
      type: 'success',
    });
  };

  const filteredTx = useMemo(
    () => (filterType === 'all' ? transactions : transactions.filter((t) => t.type === filterType)),
    [transactions, filterType]
  );

  const chartData = useMemo(() => {
    if (transactions.length === 0) {
      return [
        { name: tr('Wk 1', 'S1', 'أسبوع 1'), mad: 0 },
        { name: tr('Wk 2', 'S2', 'أسبوع 2'), mad: 0 },
        { name: tr('Wk 3', 'S3', 'أسبوع 3'), mad: 0 },
        { name: tr('Wk 4', 'S4', 'أسبوع 4'), mad: availableBalance },
      ];
    }
    return transactions
      .slice(0, 8)
      .reverse()
      .map((t, i) => ({
        name: t.created_at?.slice(5, 10) || `#${i + 1}`,
        mad: Math.abs(Number(t.amount_mad || 0)),
      }));
  }, [transactions, availableBalance, tr]);

  const txTypeLabel = (typeKey) => {
    const map = {
      all: tr('All', 'Tout', 'الكل'),
      wallet_topup: tr('Wallet Top-up', 'Rechargement', 'شحن الرصيد'),
      payout: tr('Payout', 'Retrait / Gain', 'سحب الأرباح'),
      deposit_hold: tr('Escrow Hold', 'Séquestre Bloqué', 'حجز الضمان'),
      deposit_refund: tr('Escrow Refund', 'Caution Rendue', 'استرجاع الضمان'),
      points_convert: tr('Points Convert', 'Conversion Pts', 'تحويل النقاط'),
      subscription: tr('Pack / Plan', 'Abonnement', 'اشتراك باقة'),
      rental_payment: tr('Rental Payment', 'Paiement Location', 'دفع كراء'),
      commission: tr('Commission', 'Commission', 'عمولة'),
      resell: tr('LOOPA Resell', 'Achat Définitif', 'شراء دائم'),
    };
    return map[typeKey] || typeKey.replace('_', ' ');
  };

  const txStatusLabel = (statusKey) => {
    const map = {
      completed: tr('Completed', 'Terminé', 'مكتمل'),
      pending: tr('Pending', 'En attente', 'قيد الانتظار'),
      held: tr('Held', 'Bloqué', 'محجوز'),
      refunded: tr('Refunded', 'Remboursé', 'مسترجع'),
    };
    return map[statusKey] || statusKey;
  };

  const numericPts = Number(pointsToConvert || 0);
  const convertedMadPreview = Math.max(0, Math.floor(numericPts / POINTS_PER_MAD));
  const pointsInvalid =
    userPoints < POINTS_PER_MAD ||
    !Number.isInteger(numericPts) ||
    numericPts < POINTS_PER_MAD ||
    numericPts % POINTS_PER_MAD !== 0 ||
    numericPts > userPoints;

  const numericTopUp = Number(topUpAmount || 0);

  const qrModal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {qrModalOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setQrModalOpen(false)}
                className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.94, y: 12 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm rounded-3xl border border-white/15 bg-white dark:bg-[#12151E] shadow-2xl p-6 text-center space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-start">
                      <p className="text-[10px] font-mono uppercase tracking-wider text-[#F97316]">
                        {tr('LOOPA Handover Pass', 'Pass de Remise LOOPA', 'بطاقة تسليم LOOPA')}
                      </p>
                      <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                        {profile?.full_name || tr('LOOPA Member', 'Membre LOOPA', 'عضو LOOPA')}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setQrModalOpen(false)}
                      className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-400"
                      aria-label={tr('Close', 'Fermer', 'إغلاق')}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div dir="ltr" className="mx-auto w-56 h-56 rounded-2xl bg-white p-4 flex items-center justify-center shadow-inner border border-slate-200">
                    <svg width="192" height="192" viewBox="0 0 24 24" fill="#090B10" aria-label="Member QR Code">
                      <path d="M2 2h7v7H2V2zm2 2v3h3V4H4zm11-2h7v7h-7V2zm2 2v3h3V4h-3zM2 15h7v7H2v-7zm2 2v3h3v-3H4zm7-13h2v2h-2V4zm0 4h2v2h-2V8zm2 2h2v2h-2v-2zm-2 2h2v2h-2v-2zm4 0h2v2h-2v-2zm4-2h2v2h-2v-2zm-2 4h2v2h-2v-2zm2 2h2v4h-2v-4zm-4 2h2v2h-2v-2zm-4-2h2v4h-2v-4zm2 4h4v2h-4v-2zM11 2h2v1h-2V2zm0 16h2v4h-2v-4z" />
                    </svg>
                  </div>

                  <div className="space-y-1">
                    <p dir="ltr" className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                      ID {shortMemberId}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {tr(
                        'Show this QR pass to owners or couriers during item pickup & return.',
                        'Présentez ce QR aux propriétaires ou coursiers lors du retrait et du retour.',
                        'اعرض رمز QR هذا للمالك أو الموزع عند الاستلام والإرجاع.'
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyMemberId}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-loop-gradient py-2.5 text-xs font-bold text-white shadow-sm"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {tr('Copy Member ID', 'Copier l’ID Membre', 'نسخ معرّف العضو')}
                  </button>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  const withdrawModal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {withdrawModalOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => !withdrawing && setWithdrawModalOpen(false)}
                className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.94, y: 12 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md rounded-3xl border border-emerald-500/35 bg-white dark:bg-[#12151E] shadow-2xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
                        <Landmark className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                          {tr('Withdraw Earnings', 'Retirer mes Gains', 'سحب الأرباح')}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tr('Available:', 'Disponible :', 'المتاح:')}{' '}
                          <span dir="ltr" className="font-mono font-bold text-emerald-500">
                            {availableBalance.toFixed(2)}
                          </span>{' '}
                          {madUnit}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={withdrawing}
                      onClick={() => setWithdrawModalOpen(false)}
                      className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-400"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form onSubmit={handleWithdrawSubmit} className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        {tr('Amount to Withdraw', 'Montant à retirer', 'المبلغ المطلوب سحبه')}
                      </label>
                      <ModernNumberInput
                        min={50}
                        max={Math.max(50, Math.floor(availableBalance))}
                        step={50}
                        unit={madUnit}
                        value={withdrawAmount}
                        onChange={setWithdrawAmount}
                        ariaLabel={tr('Withdrawal amount', 'Montant du retrait', 'مبلغ السحب')}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        {tr('Bank RIB / CIH / Attijari Reference', 'RIB Bancaire / Compte CIH / Attijari', 'رقم الحساب البنكي (RIB)')}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        required
                        value={withdrawRib}
                        onChange={(e) => setWithdrawRib(e.target.value)}
                        placeholder="230 780 0000000000000000 00"
                        className="loopa-input font-mono text-xs"
                      />
                    </div>
                    <div className="flex gap-2 pt-2">
                      <button
                        type="submit"
                        disabled={withdrawing || Number(withdrawAmount) < 50 || Number(withdrawAmount) > availableBalance}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-loop-gradient py-2.5 text-xs font-bold text-white shadow-glow disabled:opacity-50"
                      >
                        {withdrawing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {tr('Confirm Payout', 'Confirmer le Retrait', 'تأكيد السحب')}
                      </button>
                      <button
                        type="button"
                        disabled={withdrawing}
                        onClick={() => setWithdrawModalOpen(false)}
                        className="rounded-xl glass-pill px-4 py-2.5 text-xs font-semibold"
                      >
                        {tr('Cancel', 'Annuler', 'إلغاء')}
                      </button>
                    </div>
                  </form>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div className="space-y-6">
      {!embedded && (
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.2em] rtl:tracking-normal text-[#F97316]">
            {tr('Wallet, Points & Eco Impact', 'Portefeuille, Points & Impact Éco', 'المحفظة، النقاط والأثر البيئي')}
          </p>
          <h1 className="font-display font-extrabold text-3xl text-slate-900 dark:text-white mt-1">
            {tr('Your Metallic LOOPA Card & Circular Ledger', 'Votre Carte Métallique LOOPA & Historique', 'بطاقة LOOPA المعدنية وسجل المعاملات')}
          </h1>
        </div>
      )}

      {/* Balanced 2-Column Main Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Metallic Card + Quick Card Actions & Instant Payouts */}
        <div className="lg:col-span-5 space-y-4">
          <MetallicCard
            fullName={profile?.full_name || tr('LOOPA Member', 'Membre LOOPA', 'عضو LOOPA')}
            city={profile?.city || 'Casablanca'}
            tier={profile?.membership_tier || 'none'}
            verifiedOwner={Boolean(profile?.verified_owner)}
            points={userPoints}
            userId={user?.id || 'LP-0000'}
            className="w-full"
          />

          <SpotlightCard innerClassName="p-5 space-y-4">
            {/* Section 1: Card Utilities */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {tr('Membership Card Tools', 'Outils de Carte Membre', 'أدوات بطاقة العضوية')}
                </span>
                <span dir="ltr" className="font-mono text-[11px] text-slate-400">
                  ID {shortMemberId}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyMemberId}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl glass-pill border border-slate-200/80 dark:border-white/10 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#E84393]/50 transition-colors"
                >
                  {copiedId ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                  )}
                  <span className="truncate">
                    {copiedId
                      ? tr('Copied!', 'Copié !', 'تم النسخ!')
                      : tr('Copy ID', 'Copier l’ID', 'نسخ المعرّف')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setQrModalOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl glass-pill border border-slate-200/80 dark:border-white/10 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#E84393]/50 transition-colors"
                >
                  <QrCode className="w-3.5 h-3.5 text-[#E84393] shrink-0" />
                  <span className="truncate">
                    {tr('Enlarge QR', 'Agrandir le QR', 'تكبير رمز QR')}
                  </span>
                </button>
              </div>
            </div>

            {/* Section 2: Instant Payouts / Withdraw Earnings */}
            <div className="pt-3.5 border-t border-slate-200/70 dark:border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Landmark className="w-4 h-4 text-emerald-400 shrink-0" />
                    {tr('Withdraw Funds', 'Retirer mes Gains', 'سحب الأرباح')}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tr('Instant bank RIB transfer (min 50 MAD)', 'Virement bancaire instantané (min 50 MAD)', 'تحويل بنكي فوري (الحد الأدنى 50 درهم)')}
                  </p>
                </div>
                <span dir="ltr" className="font-mono text-xs font-bold text-emerald-500 whitespace-nowrap">
                  {availableBalance.toFixed(2)} {madUnit}
                </span>
              </div>

              <button
                type="button"
                disabled={availableBalance <= 0}
                onClick={() => setWithdrawModalOpen(true)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl glass-pill border border-slate-200 dark:border-white/15 py-2.5 px-4 text-xs font-bold text-slate-800 dark:text-white hover:border-emerald-500/50 hover:text-emerald-500 dark:hover:text-emerald-400 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" />
                <span>{tr('Withdraw Funds', 'Retirer mes Gains', 'سحب الأرباح')}</span>
              </button>

              {availableBalance <= 0 && (
                <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                  {tr(
                    'No withdrawable balance',
                    'Solde disponible insuffisant',
                    'الرصيد المتاح غير كافٍ للسحب'
                  )}
                </p>
              )}
            </div>
          </SpotlightCard>
        </div>

        {/* Right Column: KPIs + Recharge Card + Points Converter */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SpotlightCard className="p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{tr('Available MAD Wallet', 'Solde Disponible (MAD)', 'الرصيد المتاح (درهم)')}</span>
              <Wallet className="w-4 h-4 text-[#E84393]" />
            </div>
            <p className="mt-2 font-mono text-3xl font-extrabold text-emerald-500 dark:text-emerald-400">
              <AnimatedCounter value={availableBalance} decimals={2} suffix={` ${madUnit}`} />
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {tr('Instant escrow & payout balance', 'Solde séquestre & retraits instantanés', 'رصيد الضمان والسحوبات الفورية')}
            </p>
          </SpotlightCard>

          <SpotlightCard className="p-5" spotlightColor="rgba(245, 158, 11, 0.16)">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{tr('Redeemable Points', 'Points Convertibles', 'نقاط قابلة للتحويل')}</span>
              <Coins className="w-4 h-4 text-amber-400" />
            </div>
            <p className="mt-2 font-mono text-3xl font-extrabold text-amber-400">
              <AnimatedCounter value={userPoints} suffix={` ${tr('PTS', 'PTS', 'نقطة')}`} />
            </p>
            <p className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400">
              {tr('Rate', 'Taux', 'سعر الصرف')}: {POINTS_PER_MAD} {tr('Points', 'Points', 'نقاط')} = 1 {madUnit}
            </p>
          </SpotlightCard>

          {/* Recharge Wallet (Solde) */}
          <SpotlightCard className="sm:col-span-2 p-5" spotlightColor="rgba(232, 67, 147, 0.14)">
            <form onSubmit={handleTopUp} noValidate className="space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div>
                  <h3 className="font-display font-bold text-base flex items-center gap-2 text-slate-900 dark:text-white">
                    <CreditCard className="w-4 h-4 text-[#E84393]" />
                    {tr('Recharge Wallet (Add Solde)', 'Recharger le Portefeuille', 'شحن المحفظة')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr(
                      'Top up your MAD balance to activate Packs, pay rentals, or secure Escrow deposits.',
                      'Alimentez votre solde MAD pour activer des Packs, payer vos locations ou sécuriser vos cautions.',
                      'اشحن رصيدك بالدرهم لتفعيل الباقات ودفع الكراء وتأمين الودائع.'
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[100, 200, 500, 1000].map((amt) => {
                    const isActivePreset = Number(topUpAmount) === amt;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setTopUpAmount(amt)}
                        className={`rounded-full px-3 py-1 text-[11px] font-mono font-bold border transition-colors ${
                          isActivePreset
                            ? 'border-[#E84393] bg-gradient-to-r from-[#E84393]/20 to-[#F97316]/15 text-[#E84393] dark:text-white shadow-sm'
                            : 'glass-pill border-transparent text-slate-600 dark:text-slate-300 hover:border-[#E84393]/35'
                        }`}
                      >
                        <span dir="ltr">+{amt}</span> {madUnit}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-5">
                  <ModernNumberInput
                    min={20}
                    max={50000}
                    step={50}
                    unit={madUnit}
                    value={topUpAmount}
                    onChange={setTopUpAmount}
                    ariaLabel={tr('Wallet top-up amount', 'Montant du rechargement', 'مبلغ الشحن')}
                  />
                </div>
                <div className="sm:col-span-7">
                  <ModernSelect
                    value={topUpMethod}
                    onChange={(e) => setTopUpMethod(e.target.value)}
                    icon={CreditCard}
                    ariaLabel={tr('Payment method', 'Méthode de paiement', 'طريقة الدفع')}
                    options={[
                      {
                        value: 'CMI Bank Card',
                        label: tr(
                          'CMI Morocco Card (Visa / Mastercard)',
                          'Carte Marocaine CMI (Visa / Mastercard)',
                          'بطاقة CMI المغربية (Visa / Mastercard)'
                        ),
                      },
                      {
                        value: 'CIH / Attijari Transfer',
                        label: tr(
                          'Instant Bank Transfer (CIH / Attijari)',
                          'Virement Bancaire Instantané (CIH / Attijari)',
                          'تحويل بنكي فوري (CIH / التجاري وفا)'
                        ),
                      },
                      {
                        value: 'Cash Plus Voucher',
                        label: tr(
                          'Cash Plus Top-Up Code',
                          'Code Recharge Cash Plus',
                          'رمز شحن كاش بلوس'
                        ),
                      },
                    ]}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={toppingUp || numericTopUp <= 0}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-loop-gradient py-3 px-5 text-xs sm:text-sm font-bold text-white shadow-glow hover:brightness-110 active:brightness-95 disabled:opacity-45 disabled:cursor-not-allowed transition-all"
              >
                {toppingUp ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>
                  {toppingUp
                    ? tr('Processing...', 'Traitement en cours...', 'جاري الشحن...')
                    : tr(
                        `Top Up ${numericTopUp || 0} MAD`,
                        `Recharger ${numericTopUp || 0} MAD`,
                        `شحن ${numericTopUp || 0} درهم`
                      )}
                </span>
              </button>
            </form>
          </SpotlightCard>

          {/* Points Converter (2-Row Layout + Smart Validation) */}
          <SpotlightCard className="sm:col-span-2 p-5" spotlightColor="rgba(245, 158, 11, 0.14)">
            <form onSubmit={handleConvertPoints} className="space-y-3.5">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-base flex items-center gap-2 text-slate-900 dark:text-white">
                    <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                    {tr('Points Redeemer & Converter', 'Convertisseur de Points LOOPA', 'محوّل نقاط LOOPA')}
                  </h3>
                  <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[10px] font-mono font-bold text-amber-500 dark:text-amber-300">
                    {tr('8 PTS = 1 MAD', '8 PTS = 1 MAD', '8 نقاط = 1 درهم')}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tr(
                    'Convert multiples of 8 LOOPA Points directly into MAD wallet balance.',
                    'Convertissez vos Points LOOPA (par tranches de 8) directement en solde MAD.',
                    'حوّل نقاط LOOPA (مضاعفات 8) مباشرة إلى رصيد محفظتك بالدرهم.'
                  )}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <ModernNumberInput
                  step={POINTS_PER_MAD}
                  min={POINTS_PER_MAD}
                  max={Math.max(POINTS_PER_MAD, Math.floor(userPoints / POINTS_PER_MAD) * POINTS_PER_MAD)}
                  unit={tr('PTS', 'PTS', 'نقطة')}
                  value={pointsToConvert}
                  onChange={setPointsToConvert}
                  ariaLabel={tr('Points to convert', 'Points à convertir', 'النقاط المراد تحويلها')}
                  className="w-full sm:w-48"
                />

                <button
                  type="submit"
                  disabled={converting || pointsInvalid}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-loop-gradient px-5 py-2.5 text-xs font-bold text-white shadow-glow whitespace-nowrap shrink-0 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed transition-all"
                >
                  {converting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {converting
                      ? tr('Converting...', 'Conversion...', 'جاري التحويل...')
                      : tr(
                          `Get ${convertedMadPreview} MAD`,
                          `Convertir en ${convertedMadPreview} MAD`,
                          `تحويل إلى ${convertedMadPreview} درهم`
                        )}
                  </span>
                </button>
              </div>

              {userPoints < POINTS_PER_MAD ? (
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {tr(
                    'Minimum 8 PTS required',
                    'Minimum 8 PTS requis',
                    'الحد الأدنى 8 نقاط للتحويل'
                  )}
                </p>
              ) : numericPts > userPoints ? (
                <p className="text-[11px] font-medium text-rose-400">
                  {tr(
                    `You currently have ${userPoints} PTS available.`,
                    `Vous disposez actuellement de ${userPoints} PTS.`,
                    `رصيدك المتاح حالياً هو ${userPoints} نقطة.`
                  )}
                </p>
              ) : null}
            </form>
          </SpotlightCard>
        </div>
      </div>

      {/* Eco Impact Bento + Recharts Earnings Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SpotlightCard className="lg:col-span-5" innerClassName="p-6 space-y-4" spotlightColor="rgba(16, 185, 129, 0.16)">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-mono uppercase tracking-wider rtl:tracking-normal">
            <Leaf className="w-4 h-4 shrink-0" />
            <span>{tr('LOOPA ECO IMPACT', 'IMPACT ÉCOLOGIQUE LOOPA', 'الأثر البيئي لـ LOOPA')}</span>
          </div>
          <h3 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
            {tr('Share More. Waste Less.', 'Partagez Plus. Gaspillez Moins.', 'شارك أكثر. أهدر أقل.')}
          </h3>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3 text-center">
              <p className="font-mono text-xl font-extrabold text-emerald-400 tabular-nums">{profile?.total_rentals || 0}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{tr('Loops Done', 'Locations', 'عمليات الكراء')}</p>
            </div>
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3 text-center">
              <p className="font-mono text-xl font-extrabold text-emerald-400 tabular-nums">{profile?.purchases_avoided || 0}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{tr('Buys Avoided', 'Achats Évités', 'مشتريات مُتفاداة')}</p>
            </div>
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3 text-center">
              <p className="font-mono text-xl font-extrabold text-emerald-400 tabular-nums">
                <span dir="ltr">{profile?.co2_saved_kg || 0}</span> {tr('kg', 'kg', 'كغ')}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{tr('CO₂ Saved', 'CO₂ Économisé', 'CO₂ مُوفّر')}</p>
            </div>
          </div>
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-7 p-6">
          <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white mb-4">
            {tr('Wallet Activity (MAD)', 'Historique du Portefeuille (MAD)', 'سجل معاملات المحفظة (درهم)')}
          </h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="walletArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E84393" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#F97316" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#11141D', borderColor: 'rgba(255,255,255,0.1)', borderRadius: 12 }}
                />
                <Area type="monotone" dataKey="mad" stroke="#E84393" fillOpacity={1} fill="url(#walletArea)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SpotlightCard>
      </div>

      {/* Filterable Transaction Ledger */}
      <SpotlightCard className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            {tr('Transaction Ledger', 'Journal des Transactions', 'سجل المعاملات')}
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {['all', 'wallet_topup', 'payout', 'deposit_hold', 'deposit_refund', 'points_convert', 'subscription'].map((typeKey) => (
              <button
                key={typeKey}
                type="button"
                onClick={() => setFilterType(typeKey)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                  filterType === typeKey ? 'bg-loop-gradient text-white' : 'glass-pill text-slate-500 dark:text-slate-300'
                }`}
              >
                {txTypeLabel(typeKey)}
              </button>
            ))}
          </div>
        </div>

        {filteredTx.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">
            {tr('No transactions recorded yet.', 'Aucune transaction enregistrée.', 'لا توجد معاملات مسجلة بعد.')}
          </p>
        ) : (
          <>
            {/* Mobile Stacked Transaction Cards */}
            <div className="sm:hidden space-y-2.5">
              {filteredTx.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 p-3.5 space-y-1.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-slate-900 dark:text-white leading-snug">{tx.description}</p>
                    <span
                      className={`font-mono font-bold whitespace-nowrap ${
                        Number(tx.amount_mad) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      <span dir="ltr">{Number(tx.amount_mad) >= 0 ? `+${tx.amount_mad}` : tx.amount_mad}</span> {madUnit}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-mono">{txTypeLabel(tx.type)}</span>
                    <div className="flex items-center gap-2.5">
                      <span dir="ltr" className="font-mono text-amber-400">
                        {tx.points_delta > 0 ? `+${tx.points_delta}` : tx.points_delta} PTS
                      </span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">
                        {txStatusLabel(tx.status)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop/Tablet Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full min-w-[600px] text-start text-xs">
                <thead className="text-slate-400 border-b border-slate-200 dark:border-white/10">
                  <tr>
                    <th className="py-2.5 pe-4">{tr('Description', 'Description', 'الوصف')}</th>
                    <th className="py-2.5 px-3">{tr('Type', 'Type', 'النوع')}</th>
                    <th className="py-2.5 px-3">{tr('Amount (MAD)', 'Montant (MAD)', 'المبلغ (درهم)')}</th>
                    <th className="py-2.5 px-3">{tr('Points', 'Points', 'النقاط')}</th>
                    <th className="py-2.5 ps-3">{tr('Status', 'Statut', 'الحالة')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                  {filteredTx.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-3 pe-4 font-medium">{tx.description}</td>
                      <td className="py-3 px-3 font-mono text-slate-400 whitespace-nowrap">{txTypeLabel(tx.type)}</td>
                      <td
                        className={`py-3 px-3 font-mono font-bold whitespace-nowrap ${
                          Number(tx.amount_mad) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        <span dir="ltr">{Number(tx.amount_mad) >= 0 ? `+${tx.amount_mad}` : tx.amount_mad}</span> {madUnit}
                      </td>
                      <td className="py-3 px-3 font-mono text-amber-400 whitespace-nowrap">
                        <span dir="ltr">{tx.points_delta > 0 ? `+${tx.points_delta}` : tx.points_delta}</span>
                      </td>
                      <td className="py-3 ps-3 whitespace-nowrap">{txStatusLabel(tx.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </SpotlightCard>

      {qrModal}
      {withdrawModal}
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, Coins, CreditCard, Leaf, Plus, Sparkles, Wallet } from 'lucide-react';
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

  const [transactions, setTransactions] = useState([]);
  const [filterType, setFilterType] = useState('all');
  const [pointsToConvert, setPointsToConvert] = useState(80);
  const [converting, setConverting] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState(200);
  const [topUpMethod, setTopUpMethod] = useState('CMI Bank Card');
  const [toppingUp, setToppingUp] = useState(false);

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

  const handleTopUp = async (e) => {
    e.preventDefault();
    if (!user?.id || toppingUp) return;
    setToppingUp(true);
    const res = await topUpWallet({
      userId: user.id,
      currentBalance: profile?.wallet_balance_mad || 0,
      amountMad: topUpAmount,
      methodLabel: topUpMethod,
    });
    setToppingUp(false);
    if (!res.ok) {
      addToast({ title: 'Recharge failed', description: res.error, type: 'error' });
      return;
    }
    await refreshProfile();
    await loadTransactions();
    addToast({
      title: `Wallet Recharged (+${res.added} MAD)!`,
      description: `New Solde: ${res.newBalance} MAD`,
      type: 'success',
    });
  };

  const handleConvertPoints = async (e) => {
    e.preventDefault();
    if (!supabase) return;
    const pts = Number(pointsToConvert);
    if (!Number.isInteger(pts) || pts < 8 || pts % 8 !== 0) {
      addToast({
        title: 'Invalid points amount',
        description: 'Enter a multiple of 8 (8 Points = 1 MAD).',
        type: 'error',
      });
      return;
    }
    if (pts > Number(profile?.loopa_points || 0)) {
      addToast({ title: 'Insufficient LOOPA Points', type: 'error' });
      return;
    }
    setConverting(true);
    const { data, error } = await supabase.rpc('convert_loopa_points', {
      p_points: pts,
    });
    setConverting(false);
    if (error || !data?.ok) {
      addToast({
        title: 'Conversion failed',
        description: error?.message || data?.error || 'Ensure points are a multiple of 8.',
        type: 'error',
      });
      return;
    }
    await refreshProfile();
    await loadTransactions();
    addToast({
      title: `Converted ${pointsToConvert} Points!`,
      description: `+${data.mad_added} MAD credited to your LOOPA Wallet.`,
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
        { name: 'Week 1', mad: 0 },
        { name: 'Week 2', mad: 0 },
        { name: 'Week 3', mad: 0 },
        { name: 'Week 4', mad: Number(profile?.wallet_balance_mad || 0) },
      ];
    }
    return transactions
      .slice(0, 8)
      .reverse()
      .map((t, i) => ({
        name: t.created_at?.slice(5, 10) || `Tx ${i + 1}`,
        mad: Math.abs(Number(t.amount_mad || 0)),
      }));
  }, [transactions, profile?.wallet_balance_mad]);

  return (
    <div className="space-y-6">
      {!embedded && (
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#F97316]">
            Wallet, Points & Eco Impact
          </p>
          <h1 className="font-display font-extrabold text-3xl text-slate-900 dark:text-white mt-1">
            Your Metallic LOOPA Card & Circular Ledger
          </h1>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-5">
          <MetallicCard
            fullName={profile?.full_name || 'LOOPA Member'}
            city={profile?.city || 'Casablanca'}
            tier={profile?.membership_tier || 'none'}
            verifiedOwner={Boolean(profile?.verified_owner)}
            points={profile?.loopa_points || 0}
            userId={user?.id || 'LP-0000'}
          />
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SpotlightCard className="p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{tr('Available MAD Wallet', 'Solde Disponible (MAD)')}</span>
              <Wallet className="w-4 h-4 text-[#E84393]" />
            </div>
            <p className="mt-2 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
              <AnimatedCounter value={profile?.wallet_balance_mad || 0} decimals={2} suffix=" MAD" />
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{tr('Instant escrow & payout balance', 'Solde séquestre & retraits instantanés')}</p>
          </SpotlightCard>

          <SpotlightCard className="p-5" spotlightColor="rgba(245, 158, 11, 0.16)">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{tr('Redeemable Points', 'Points Convertibles')}</span>
              <Coins className="w-4 h-4 text-amber-400" />
            </div>
            <p className="mt-2 font-mono text-3xl font-extrabold text-amber-400">
              <AnimatedCounter value={profile?.loopa_points || 0} suffix=" PTS" />
            </p>
            <p className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400">
              {tr('Rate', 'Taux')}: {POINTS_PER_MAD} Points = 1 MAD
            </p>
          </SpotlightCard>

          {/* Recharge Wallet (Solde) */}
          <SpotlightCard className="sm:col-span-2 p-5" spotlightColor="rgba(16, 185, 129, 0.14)">
            <form onSubmit={handleTopUp} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-base flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-emerald-400" /> {tr('Recharge Wallet (Add Solde)', 'Recharger le Portefeuille (Solde)')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr(
                      'Top up your MAD balance to activate Packs, pay rentals, or secure Escrow deposits.',
                      'Alimentez votre solde MAD pour activer des Packs, payer vos locations ou sécuriser vos cautions.'
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[100, 200, 500, 1000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTopUpAmount(amt)}
                      className={`rounded-full px-3 py-1 text-[11px] font-mono font-bold transition-colors ${
                        Number(topUpAmount) === amt
                          ? 'bg-emerald-500 text-white'
                          : 'glass-pill text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      +{amt} MAD
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <ModernNumberInput
                  min={20}
                  max={50000}
                  step={50}
                  unit="MAD"
                  value={topUpAmount}
                  onChange={setTopUpAmount}
                  ariaLabel="Wallet top-up amount"
                  className="sm:w-44"
                />
                <div className="flex-1">
                  <ModernSelect
                    value={topUpMethod}
                    onChange={(e) => setTopUpMethod(e.target.value)}
                    icon={CreditCard}
                    ariaLabel="Payment method"
                    options={[
                      { value: 'CMI Bank Card', label: 'CMI Morocco Card (Visa / Mastercard)' },
                      { value: 'CIH / Attijari Transfer', label: 'Instant Bank Transfer (CIH / Attijari)' },
                      { value: 'Cash Plus Voucher', label: 'Cash Plus Top-Up Code' },
                    ]}
                  />
                </div>
                <button
                  type="submit"
                  disabled={toppingUp}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {toppingUp ? 'Adding...' : `Add ${Number(topUpAmount) || 0} MAD`}
                </button>
              </div>
            </form>
          </SpotlightCard>

          {/* Points Converter */}
          <SpotlightCard className="sm:col-span-2 p-5">
            <form onSubmit={handleConvertPoints} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-display font-bold text-base flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" /> Points Redeemer & Converter
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Convert multiples of 8 LOOPA Points directly into MAD wallet balance.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <ModernNumberInput
                  step={8}
                  min={8}
                  unit="PTS"
                  value={pointsToConvert}
                  onChange={setPointsToConvert}
                  ariaLabel="Points to convert"
                  className="w-40"
                />
                <button
                  type="submit"
                  disabled={converting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-loop-gradient px-4 py-2 text-xs font-bold text-white"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  {converting
                    ? 'Converting...'
                    : `Get ${Math.max(0, Math.floor((Number(pointsToConvert) || 0) / POINTS_PER_MAD))} MAD`}
                </button>
              </div>
            </form>
          </SpotlightCard>
        </div>
      </div>

      {/* Eco Impact Bento + Recharts Earnings Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SpotlightCard className="lg:col-span-5" innerClassName="p-6 space-y-4" spotlightColor="rgba(16, 185, 129, 0.16)">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-mono uppercase">
            <Leaf className="w-4 h-4" /> LOOPA Eco Impact
          </div>
          <h3 className="font-display font-bold text-2xl">Share More. Waste Less.</h3>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3 text-center">
              <p className="font-mono text-xl font-extrabold text-emerald-400">{profile?.total_rentals || 0}</p>
              <p className="text-[11px] text-slate-400">Loops Done</p>
            </div>
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3 text-center">
              <p className="font-mono text-xl font-extrabold text-emerald-400">{profile?.purchases_avoided || 0}</p>
              <p className="text-[11px] text-slate-400">Buys Avoided</p>
            </div>
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3 text-center">
              <p className="font-mono text-xl font-extrabold text-emerald-400">{profile?.co2_saved_kg || 0} kg</p>
              <p className="text-[11px] text-slate-400">CO₂ Saved</p>
            </div>
          </div>
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-7 p-6">
          <h3 className="font-display font-bold text-lg mb-4">Wallet Activity (MAD)</h3>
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
          <h3 className="font-display font-bold text-lg">Transaction Ledger</h3>
          <div className="flex flex-wrap gap-1.5">
            {['all', 'wallet_topup', 'payout', 'deposit_hold', 'deposit_refund', 'points_convert', 'subscription'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold capitalize ${
                  filterType === t ? 'bg-loop-gradient text-white' : 'glass-pill text-slate-500'
                }`}
              >
                {t.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {filteredTx.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">No transactions recorded yet.</p>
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
                      {Number(tx.amount_mad) >= 0 ? `+${tx.amount_mad}` : tx.amount_mad} MAD
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-mono capitalize">{tx.type.replace('_', ' ')}</span>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-amber-400">
                        {tx.points_delta > 0 ? `+${tx.points_delta}` : tx.points_delta} PTS
                      </span>
                      <span className="capitalize rounded-full bg-white/10 px-2 py-0.5 text-[10px]">
                        {tx.status}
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
                      <td className="py-3 pr-4 font-medium">{tx.description}</td>
                      <td className="py-3 px-3 font-mono text-slate-400 whitespace-nowrap">{tx.type}</td>
                      <td
                        className={`py-3 px-3 font-mono font-bold whitespace-nowrap ${
                          Number(tx.amount_mad) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {Number(tx.amount_mad) >= 0 ? `+${tx.amount_mad}` : tx.amount_mad} MAD
                      </td>
                      <td className="py-3 px-3 font-mono text-amber-400 whitespace-nowrap">
                        {tx.points_delta > 0 ? `+${tx.points_delta}` : tx.points_delta}
                      </td>
                      <td className="py-3 pl-3 capitalize whitespace-nowrap">{tx.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </SpotlightCard>
    </div>
  );
}

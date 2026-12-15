import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertCircle, Building2, PlusCircle, Sparkles, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { useRealtimeItems } from '../hooks/useRealtimeItems';
import { useRealtimeBookings } from '../hooks/useRealtimeBookings';
import { supabase } from '../lib/supabase';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { ModernSelect } from '../components/ui/ModernSelect';
import { COMMISSION_RATE, getItemStatusMeta, requiresModerationReview } from '../utils/loopaLogic';

export function BusinessDashboardPage() {
  const { user, profile } = useAuth();
  const { tr } = useLanguage();
  const { addToast } = useToast();
  const { items, refetch } = useRealtimeItems({ ownerId: user?.id, enableToastOnInsert: false });
  const { bookings } = useRealtimeBookings({ userId: user?.id });

  const ownerBookings = bookings.filter((b) => b.owner_id === user?.id);

  const revenueStats = useMemo(() => {
    const completed = ownerBookings.filter((b) => b.status === 'completed');
    const netRevenue = completed.reduce(
      (sum, b) => sum + Number(b.base_amount_mad - b.discount_mad) * (1 - COMMISSION_RATE),
      0
    );
    const bookingCountsByItem = {};
    ownerBookings.forEach((b) => {
      bookingCountsByItem[b.item_id] = (bookingCountsByItem[b.item_id] || 0) + 1;
    });
    const idleItems = items.filter((i) => !bookingCountsByItem[i.id] && i.status === 'available');

    const perItemProfit = items.map((item) => {
      const count = bookingCountsByItem[item.id] || 0;
      return {
        name: item.title.slice(0, 14),
        bookings: count,
        estProfit: Math.round(count * Number(item.daily_price_mad || 0) * (1 - COMMISSION_RATE)),
      };
    });

    return { netRevenue, completedCount: completed.length, idleItems, perItemProfit };
  }, [items, ownerBookings]);

  const handleStatusChange = async (itemId, nextStatus) => {
    if (!supabase) return;
    await supabase.from('items').update({ status: nextStatus }).eq('id', itemId);
    await refetch();
    addToast({ title: `Item status set to ${nextStatus}`, type: 'info' });
  };

  const handleToggleFeatured = async (item) => {
    if (!supabase) return;
    await supabase.from('items').update({ is_featured: !item.is_featured }).eq('id', item.id);
    await refetch();
    addToast({
      title: !item.is_featured ? 'Featured Boost Enabled' : 'Featured Boost Paused',
      type: 'success',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-mono uppercase ltr:tracking-[0.2em] rtl:tracking-normal text-[#F97316]">
            {tr('LOOPA Business & Corporate Fleet', 'LOOPA Business & Flotte Pro', 'أسطول LOOPA للأعمال والشركات')}
          </p>
          <h1 className="font-display font-extrabold text-3xl text-slate-900 dark:text-white mt-1">
            {profile?.business_name || tr('Partner Inventory & Revenue Analytics', 'Inventaire Partenaire & Revenus', 'مخزون الشريك وتحليلات الأرباح')}
          </h1>
        </div>
        <Link
          to="/list-item"
          className="btn-loop-primary shrink-0 self-start sm:self-auto inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-loop-gradient px-5 py-2.5 text-xs font-bold text-white shadow-glow"
        >
          <PlusCircle className="w-4 h-4 shrink-0" />
          <span>{tr('Add Fleet Item', 'Ajouter un Article', 'إضافة منتج للأسطول')}</span>
        </Link>
      </div>

      {/* Business KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SpotlightCard className="p-5">
          <p className="text-xs text-slate-400">Net Business Revenue (After 15%)</p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-emerald-400">
            <AnimatedCounter value={revenueStats.netRevenue} suffix=" MAD" />
          </p>
        </SpotlightCard>
        <SpotlightCard className="p-5">
          <p className="text-xs text-slate-400">Managed Fleet Items</p>
          <p className="mt-2 font-mono text-2xl font-extrabold">
            <AnimatedCounter value={items.length} />
          </p>
        </SpotlightCard>
        <SpotlightCard className="p-5">
          <p className="text-xs text-slate-400">Completed Loops</p>
          <p className="mt-2 font-mono text-2xl font-extrabold">
            <AnimatedCounter value={revenueStats.completedCount} />
          </p>
        </SpotlightCard>
        <SpotlightCard className="p-5">
          <p className="text-xs text-slate-400">Idle Item Alerts</p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-amber-400">
            <AnimatedCounter value={revenueStats.idleItems.length} />
          </p>
        </SpotlightCard>
      </div>

      {/* Recharts Analytics + Idle Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SpotlightCard className="lg:col-span-7 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#E84393]" /> Profit-per-Item Breakdown (MAD)
            </h2>
            <span className="text-[11px] font-mono text-slate-400">Peak Window: Fri–Sun</span>
          </div>
          {revenueStats.perItemProfit.length === 0 ? (
            <div className="h-56 rounded-2xl border border-dashed border-slate-300 dark:border-white/10 flex flex-col items-center justify-center text-center p-6">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No fleet items listed under your account yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                Add items to your inventory to track monthly revenue, bookings, and profit per item here.
              </p>
              <Link
                to="/list-item"
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-loop-gradient px-4 py-2 text-xs font-bold text-white"
              >
                <PlusCircle className="w-3.5 h-3.5" /> Add Fleet Item
              </Link>
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueStats.perItemProfit}>
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#11141D', borderColor: 'rgba(255,255,255,0.1)', borderRadius: 12 }}
                  />
                  <Bar dataKey="estProfit" fill="#E84393" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-5" innerClassName="p-6 space-y-4">
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400" /> Idle & Corporate Contracts
          </h2>
          {items.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No fleet items yet — idle utilization alerts will appear automatically once you list gear.
            </p>
          ) : revenueStats.idleItems.length > 0 ? (
            <div className="space-y-2 max-h-36 overflow-y-auto">
              {revenueStats.idleItems.map((i) => (
                <div key={i.id} className="rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-xs flex justify-between">
                  <span className="truncate font-semibold">{i.title}</span>
                  <span className="text-amber-400 font-mono">0 bookings — Boost?</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-emerald-400">All listed fleet items have active utilization.</p>
          )}

          <div className="rounded-2xl bg-slate-100 dark:bg-white/5 p-4 text-xs space-y-1.5">
            <p className="font-bold flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-[#F97316]" /> Corporate & University Contracts
            </p>
            <p className="text-slate-500 dark:text-slate-300">
              Tier: <strong className="uppercase">{profile?.role || 'user'}</strong> • 15% Partner Commission • Instant CIN Escrow Settlement.
            </p>
          </div>
        </SpotlightCard>
      </div>

      {/* Inventory Manager Table */}
      <SpotlightCard className="p-6">
        <h2 className="font-display font-bold text-lg mb-4">Inventory Manager & Featured Boost</h2>
        {items.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-xs text-slate-400">No inventory items listed yet.</p>
            <Link
              to="/list-item"
              className="inline-flex items-center gap-1.5 rounded-full bg-loop-gradient px-4 py-2 text-xs font-bold text-white"
            >
              <PlusCircle className="w-3.5 h-3.5" /> List Your First Fleet Item
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[580px] text-start text-xs">
              <thead className="text-slate-400 border-b border-slate-200 dark:border-white/10">
                <tr>
                  <th className="py-2.5">Item</th>
                  <th className="py-2.5">Category</th>
                  <th className="py-2.5">Daily Rate</th>
                  <th className="py-2.5">Status</th>
                  <th className="py-2.5">Featured Boost</th>
                  <th className="py-2.5">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 font-semibold">{item.title}</td>
                    <td className="py-3 text-slate-400">{item.category}</td>
                    <td className="py-3 font-mono">{item.daily_price_mad} MAD</td>
                    <td className="py-3">
                      {requiresModerationReview(item.status) ? (
                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getItemStatusMeta(item.status, tr).badgeClass}`}>
                          {getItemStatusMeta(item.status, tr).label}
                        </span>
                      ) : (
                        <div className="min-w-[165px]">
                          <ModernSelect
                            value={item.status}
                            onChange={(e) => handleStatusChange(item.id, e.target.value)}
                            ariaLabel={tr('Item status', 'Statut de l’article', 'حالة الإعلان')}
                            options={[
                              { value: 'available', label: tr('Available', 'Disponible', 'متاح') },
                              { value: 'rented', label: tr('Rented', 'Loué', 'مؤجر') },
                              { value: 'maintenance', label: tr('Paused', 'En pause', 'متوقف مؤقتاً') },
                              { value: 'sold', label: tr('Sold', 'Vendu', 'مُباع') },
                            ]}
                          />
                        </div>
                      )}
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        onClick={() => handleToggleFeatured(item)}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold ${
                          item.is_featured
                            ? 'bg-amber-500 text-white'
                            : 'glass-pill text-slate-500 hover:text-amber-400'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" /> {item.is_featured ? 'Featured' : 'Boost'}
                      </button>
                    </td>
                    <td className="py-3">
                      <Link
                        to={`/edit-item/${item.id}`}
                        className="rounded-lg glass-pill px-3 py-1 text-[11px] font-bold text-[#E84393] hover:bg-[#E84393]/10"
                      >
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SpotlightCard>
    </div>
  );
}

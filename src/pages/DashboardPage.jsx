import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  Bell,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Coins,
  Compass,
  Edit3,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  Star,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { useRealtimeBookings } from '../hooks/useRealtimeBookings';
import { useRealtimeItems } from '../hooks/useRealtimeItems';
import { useNotifications } from '../hooks/useNotifications';
import { supabase } from '../lib/supabase';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { ItemCard } from '../components/ui/ItemCard';
import { ModernNumberInput } from '../components/ui/ModernNumberInput';
import { ActiveLoopsPanel } from '../components/dashboard/ActiveLoopsPanel';
import { MessagesInboxPanel } from '../components/dashboard/MessagesInboxPanel';
import { GroupInviteModal } from '../components/booking/GroupInviteModal';
import {
  MembershipStatusPill,
  SubscriptionReferenceCard,
} from '../components/ui/SubscriptionStatusStrip';
import { WalletPage } from './WalletPage';
import { COMMISSION_RATE, getItemStatusMeta, requiresModerationReview } from '../utils/loopaLogic';
import { UserAvatar } from '../components/ui/UserAvatar';
import { formatNotificationDisplay } from '../utils/notificationHelpers';

const MODES = [
  { id: 'renter', label: 'Renter Mode' },
  { id: 'owner', label: 'Owner Mode' },
  { id: 'business', label: 'Business Mode' },
];

const VALID_DASHBOARD_TABS = new Set([
  'active-loops',
  'messages',
  'notifications',
  'listings',
  'saved',
  'history',
  'wallet',
]);

export function DashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, profile, switchAccountMode } = useAuth();
  const { favoriteSet } = useFavorites();
  const { tr, t } = useLanguage();
  const { addToast } = useToast();

  const modeLabels = {
    renter: tr('Renter Mode', 'Mode Locataire', 'وضع المكتري'),
    owner: tr('Owner Mode', 'Mode Propriétaire', 'وضع المالك'),
    business: tr('Business Mode', 'Mode Entreprise', 'وضع الأعمال'),
  };

  const { bookings, error: bookingsError, refetch: refetchBookings } = useRealtimeBookings({
    userId: user?.id,
    scope: 'dashboard',
  });
  const { items, error: itemsError, refetch: refetchItems } = useRealtimeItems({
    enableToastOnInsert: true,
  });
  const {
    notifications,
    unreadCount,
    markAllRead,
    markOneRead,
    dismissNotification,
    clearAllNotifications,
  } = useNotifications(user?.id, 'dashboard');
  const [notifFilter, setNotifFilter] = useState('all'); // 'all' | 'unread'
  const [modalInviteToken, setModalInviteToken] = useState(null);
  const [modalGroupId, setModalGroupId] = useState(null);

  const rawTab = searchParams.get('tab') || 'active-loops';
  const activeTab = VALID_DASHBOARD_TABS.has(rawTab) ? rawTab : 'active-loops';

  const [priceEdits, setPriceEdits] = useState({});
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [busyListingId, setBusyListingId] = useState(null);
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    if (!supabase || !user?.id) return;
    supabase
      .from('reviews')
      .select('*, item:items(title), reviewer:profiles!reviews_reviewer_id_fkey(full_name), reviewee:profiles!reviews_reviewee_id_fkey(full_name)')
      .or(`reviewer_id.eq.${user.id},reviewee_id.eq.${user.id}`)
      .order('created_at', { ascending: false })
      .then(({ data }) => setReviews(data || []));
  }, [user?.id, activeTab]);

  const mode = profile?.account_mode || 'renter';
  const userCity = profile?.city || 'Casablanca';

  const myItems = useMemo(() => items.filter((i) => i.owner_id === user?.id), [items, user?.id]);
  const savedItems = useMemo(() => items.filter((i) => favoriteSet.has(i.id)), [items, favoriteSet]);
  const myModerationItems = useMemo(
    () => myItems.filter((i) => requiresModerationReview(i.status)),
    [myItems]
  );

  // KPI computations
  const activeLoops = bookings.filter((b) =>
    ['pending_hold', 'confirmed', 'handover_verified', 'active', 'return_verified'].includes(b.status)
  );
  const activeRentingCount = activeLoops.filter((b) => b.renter_id === user?.id).length;
  const activeLendingCount = activeLoops.filter((b) => b.owner_id === user?.id).length;

  const pendingRequests = bookings.filter((b) => ['pending', 'confirmed'].includes(b.status));

  const { totalEarnedMad, totalSpentMad, combinedVolumeMad } = useMemo(() => {
    const earned = bookings
      .filter((b) => b.owner_id === user?.id && b.status === 'completed')
      .reduce(
        (sum, b) => sum + Number((Number(b.base_amount_mad || 0) - Number(b.discount_mad || 0)) * (1 - COMMISSION_RATE)),
        0
      );
    const spent = bookings
      .filter((b) => b.renter_id === user?.id && b.status !== 'cancelled')
      .reduce((sum, b) => sum + Number(b.total_paid_mad || 0), 0);
    return {
      totalEarnedMad: Math.round(earned),
      totalSpentMad: Math.round(spent),
      combinedVolumeMad: Math.round(earned + spent),
    };
  }, [bookings, user?.id]);

  const pastAndPendingBookings = useMemo(
    () => bookings.filter((b) => ['pending', 'completed', 'cancelled', 'disputed'].includes(b.status)),
    [bookings]
  );

  const handleToggleItemAvailability = async (item) => {
    if (!supabase || busyListingId) return;
    if (requiresModerationReview(item.status) || item.status === 'sold') {
      const label = getItemStatusMeta(item.status, tr).label;
      addToast({
        title: tr(`Listing status: ${label}`, `Statut : ${label}`, `حالة الإعلان: ${label}`),
        type: 'info',
      });
      return;
    }
    const nextStatus = item.status === 'available' ? 'maintenance' : 'available';
    setBusyListingId(item.id);
    const { error } = await supabase.from('items').update({ status: nextStatus }).eq('id', item.id);
    setBusyListingId(null);
    if (error) {
      addToast({ title: 'Could not update availability', description: error.message, type: 'error' });
      return;
    }
    await refetchItems();
    addToast({
      title: nextStatus === 'available' ? 'Listing is now Available' : 'Listing paused (Unavailable)',
      type: 'success',
    });
  };

  const handleSaveDailyPrice = async (item) => {
    if (!supabase || busyListingId) return;
    const raw = priceEdits[item.id] ?? item.daily_price_mad;
    const nextPrice = Number(raw);
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      addToast({ title: 'Enter a valid MAD daily rate', type: 'error' });
      return;
    }
    setBusyListingId(item.id);
    const { error } = await supabase.from('items').update({ daily_price_mad: nextPrice }).eq('id', item.id);
    setBusyListingId(null);
    if (error) {
      addToast({ title: 'Could not update price', description: error.message, type: 'error' });
      return;
    }
    await refetchItems();
    addToast({ title: `Daily rate updated to ${nextPrice} MAD`, type: 'success' });
  };

  const handleDeleteListing = async (itemId) => {
    if (!supabase || busyListingId) return;
    setBusyListingId(itemId);
    const { error } = await supabase.from('items').delete().eq('id', itemId);
    setBusyListingId(null);
    setConfirmDeleteId(null);
    if (error) {
      addToast({ title: 'Could not delete listing', description: error.message, type: 'error' });
      return;
    }
    await refetchItems();
    addToast({ title: 'Listing deleted', type: 'info' });
  };

  const handleBookingDecision = async (booking, nextStatus) => {
    if (!supabase) return;
    const { error } = await supabase.from('bookings').update({ status: nextStatus }).eq('id', booking.id);
    if (error) {
      addToast({ title: 'Action failed', description: error.message, type: 'error' });
      return;
    }
    await refetchBookings();
    addToast({
      title: nextStatus === 'confirmed' ? `Confirmed ${booking.booking_code}` : `Cancelled ${booking.booking_code}`,
      type: nextStatus === 'confirmed' ? 'success' : 'info',
    });
  };

  return (
    <div className="space-y-6">
      {(bookingsError || itemsError) && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-200">
          <strong>Database sync notice:</strong> {bookingsError || itemsError}. Ensure{' '}
          <code className="font-mono">supabase/migrations/001_loopa_schema.sql</code> has been executed in your Supabase SQL Editor.
        </div>
      )}

      {myModerationItems.length > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2">
          <p className="text-xs font-bold text-amber-600 dark:text-amber-300">
            {tr(
              `Listings Awaiting Review or Edits (${myModerationItems.length})`,
              `Annonces en attente de validation ou modification (${myModerationItems.length})`,
              `إعلانات بانتظار المراجعة أو التعديل (${myModerationItems.length})`
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {myModerationItems.map((myItem) => {
              const meta = getItemStatusMeta(myItem.status, tr);
              return (
                <Link
                  key={myItem.id}
                  to={`/edit-item/${myItem.id}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-white/80 dark:bg-[#171A23] border border-amber-500/30 px-3 py-1.5 text-xs hover:border-[#E84393]"
                >
                  <span className="font-semibold">{myItem.title}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                  <span className="text-[#E84393] font-bold">
                    {tr('Edit', 'Modifier', 'تعديل')} →
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Header + Animated Role Switcher (clear separation below sticky navbar) */}
      <div className="pt-2 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#F97316]">
              {userCity} Hub • {profile?.verified_owner ? tr('Verified Owner', 'Propriétaire Vérifié', 'مالك موثق') : tr('Standard Member', 'Membre Standard', 'عضو عادي')}
            </p>
            <MembershipStatusPill active={profile?.membership_tier === 'plus'} />
          </div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 dark:text-white mt-0.5 truncate">
            {tr('Welcome,', 'Bienvenue,', 'مرحباً،')} {profile?.full_name || user?.email?.split('@')[0] || 'Looper'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex flex-wrap rounded-2xl sm:rounded-full p-1 glass-pill gap-1">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => switchAccountMode(m.id)}
                className={`relative px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                  mode === m.id ? 'text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {mode === m.id && (
                  <motion.span
                    layoutId="dashboardModePill"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-loop-gradient z-0"
                  />
                )}
                <span className="relative z-10">{modeLabels[m.id] || m.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* A. Top 3-Card KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SpotlightCard className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t('activeLoops')}</span>
            <Activity className="w-4 h-4 text-[#E84393]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            <AnimatedCounter value={activeLoops.length} />
          </p>
          <p className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {activeRentingCount} {tr('renting', 'locataire')} • {activeLendingCount} {tr('lending', 'prêteur')}
          </p>
        </SpotlightCard>

        <SpotlightCard className="p-5" spotlightColor="rgba(245, 158, 11, 0.15)">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{tr('Pending Requests', 'Demandes en Attente')}</span>
            <CalendarClock className="w-4 h-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-amber-400">
            <AnimatedCounter value={pendingRequests.length} />
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {tr('Awaiting approval or handover OTP', 'En attente de validation ou OTP')}
          </p>
        </SpotlightCard>

        <SpotlightCard className="p-5" spotlightColor="rgba(16, 185, 129, 0.16)">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{tr('Total Earnings / Spent', 'Revenus / Dépenses Total')}</span>
            <Coins className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-emerald-400">
            <AnimatedCounter value={combinedVolumeMad} suffix=" MAD" />
          </p>
          <p className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {tr('Earned', 'Gagné')}: {totalEarnedMad} MAD • {tr('Spent', 'Dépensé')}: {totalSpentMad} MAD
          </p>
        </SpotlightCard>
      </div>

      {/* B. Membership & Active Gear Packs Reference Strip */}
      <SubscriptionReferenceCard variant="compact" />

      {/* TAB 1: Active Loops (Default) */}
      {activeTab === 'active-loops' && (
        <ActiveLoopsPanel bookings={bookings} refetch={refetchBookings} />
      )}

      {/* TAB: Messages & Support Inbox */}
      {activeTab === 'messages' && <MessagesInboxPanel bookings={bookings} />}

      {/* TAB: Saved / Favorite Items */}
      {activeTab === 'saved' && (
        <SpotlightCard innerClassName="p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                {tr('Saved & Favorite Items', 'Articles Favoris Enregistrés', 'العناصر المحفوظة والمفضلة')} ({savedItems.length})
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                {tr('Quickly access gear you bookmarked across Morocco.', 'Retrouvez rapidement les équipements enregistrés.', 'الوصول السريع للمعدات التي قمت بحفظها.')}
              </p>
            </div>
            <Link
              to="/marketplace"
              className="inline-flex items-center gap-1.5 rounded-full bg-loop-gradient px-4 py-2 text-xs font-bold text-white shadow-glow"
            >
              <Compass className="w-4 h-4" /> {tr('Explore Marketplace', 'Explorer le Marché', 'استكشف السوق')}
            </Link>
          </div>
          {savedItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/10 p-10 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {tr('No saved items yet. Tap the bookmark icon on any listing to save it here.', 'Aucun favori pour l’instant.', 'لا توجد عناصر محفوظة حالياً.')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {savedItems.map((item) => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </SpotlightCard>
      )}

      {/* TAB 2: My Listings */}
      {activeTab === 'listings' && (
        <SpotlightCard innerClassName="p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                My Gear Listings ({myItems.length})
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Toggle availability, adjust daily MAD rates, edit details, or remove idle listings.
              </p>
            </div>
            <Link
              to="/list-item"
              className="inline-flex items-center gap-1.5 rounded-full bg-loop-gradient px-4 py-2 text-xs font-bold text-white shadow-glow"
            >
              <PlusCircle className="w-4 h-4" /> + List Item
            </Link>
          </div>

          {myItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/10 p-10 text-center space-y-4">
              <p className="text-sm text-slate-500 dark:text-slate-400">You haven’t listed any items yet.</p>
              <Link
                to="/list-item"
                className="inline-flex items-center gap-1.5 rounded-full bg-loop-gradient px-5 py-2.5 text-xs font-bold text-white"
              >
                <PlusCircle className="w-4 h-4" /> List Your First Item
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {myItems.map((item) => {
                const editVal = priceEdits[item.id] ?? item.daily_price_mad;
                const isBusy = busyListingId === item.id;
                const isAvailable = item.status === 'available';
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <img
                        src={item.photos?.[0] || '/placeholder.svg'}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        className="w-16 h-16 rounded-xl object-cover shrink-0 bg-[#F6F4EE]"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/items/${item.id}`}
                            className="font-display font-bold text-sm text-slate-900 dark:text-white hover:text-[#E84393] truncate"
                          >
                            {item.title}
                          </Link>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${getItemStatusMeta(item.status, tr).badgeClass}`}
                          >
                            {getItemStatusMeta(item.status, tr).label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {item.category} • {item.city}
                        </p>
                        {item.admin_review_note && (
                          <p className="text-[11px] text-amber-400">Admin Note: {item.admin_review_note}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {/* Inline Daily MAD Rate Editor */}
                      <div className="flex items-center gap-1.5">
                        <ModernNumberInput
                          compact
                          min={5}
                          step={5}
                          unit="MAD/d"
                          value={editVal}
                          onChange={(val) => setPriceEdits((p) => ({ ...p, [item.id]: val }))}
                          ariaLabel={`Daily rate for ${item.title}`}
                          className="w-40"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSaveDailyPrice(item)}
                          className="rounded-xl bg-loop-gradient px-3 py-1.5 text-[11px] font-bold text-white"
                        >
                          {tr('Save', 'Enregistrer', 'حفظ')}
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleItemAvailability(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl glass-pill px-3 py-1.5 text-xs font-semibold hover:border-emerald-400"
                      >
                        {isAvailable ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5 text-amber-400" /> {tr('Pause', 'Pause', 'إيقاف مؤقت')}
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5 text-emerald-400" /> {tr('Activate', 'Activer', 'تفعيل')}
                          </>
                        )}
                      </button>

                      <Link
                        to={`/edit-item/${item.id}`}
                        className="inline-flex items-center gap-1 rounded-xl glass-pill px-3 py-1.5 text-xs font-semibold hover:border-[#E84393]"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#E84393]" /> {tr('Edit', 'Modifier', 'تعديل')}
                      </Link>

                      {confirmDeleteId === item.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteListing(item.id)}
                            className="rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-bold text-white"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-xl glass-pill px-2.5 py-1.5 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Delete ${item.title}`}
                          className="rounded-xl glass-pill p-1.5 text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SpotlightCard>
      )}

      {/* TAB 3: Requests & History (Expanded 100% Full Width) */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          <SpotlightCard innerClassName="p-6 space-y-5">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              {tr('Booking Requests, Past Loops & Cancelled', 'Demandes, Locations Passées & Annulations', 'طلبات الحجز، السجل والملغاة')} ({pastAndPendingBookings.length})
            </h2>

            {pastAndPendingBookings.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                {tr(
                  'No pending requests, completed loops, or cancellations recorded yet.',
                  'Aucune demande en attente, location terminée ou annulation enregistrée.',
                  'لا توجد طلبات معلقة أو حجوزات مكتملة أو ملغاة بعد.'
                )}
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {pastAndPendingBookings.map((b) => {
                  const isOwner = b.owner_id === user?.id;
                  return (
                    <div
                      key={b.id}
                      className="rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-[#F97316] font-bold">{b.booking_code}</span>
                          <span className="mx-1.5 text-slate-400">•</span>
                          <span className="font-bold text-slate-900 dark:text-white">{b.item?.title || 'Rental Item'}</span>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase ${
                            b.status === 'completed'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : b.status === 'cancelled'
                                ? 'bg-slate-500/20 text-slate-400'
                                : 'bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                        <span>
                          {isOwner ? tr('Lending to', 'Prêt à', 'إعارة لـ') : tr('Renting from', 'Location de', 'استئجار من')}{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {(isOwner ? b.renter?.full_name : b.owner?.full_name) || 'Looper'}
                          </strong>{' '}
                          ({b.start_date} → {b.end_date})
                        </span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {b.total_paid_mad} MAD
                        </span>
                      </div>

                      {b.status === 'pending' && isOwner && (
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleBookingDecision(b, 'confirmed')}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 font-bold text-white hover:bg-emerald-600"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> {tr('Confirm Request', 'Confirmer', 'تأكيد الطلب')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBookingDecision(b, 'cancelled')}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-1.5 font-bold text-rose-400 hover:bg-rose-500/25"
                          >
                            <XCircle className="w-3.5 h-3.5" /> {tr('Decline', 'Refuser', 'رفض')}
                          </button>
                        </div>
                      )}

                      {b.status === 'completed' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-white/10">
                          <span className="text-emerald-400 font-mono">
                            {tr('Receipt', 'Reçu', 'إيصال')} {b.proof_receipt?.receipt_no || 'VERIFIED'} • +{b.points_earned || 0} PTS
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const next = new URLSearchParams(searchParams);
                              next.set('tab', 'active-loops');
                              next.set('booking', b.id);
                              setSearchParams(next, { replace: true });
                            }}
                            className="font-semibold text-[#E84393] hover:underline"
                          >
                            {tr('Inspect Receipt & Chat →', 'Voir Reçu & Chat →', 'عرض الإيصال والمحادثة ←')}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </SpotlightCard>

          {/* Submitted & Received Reviews (Full Width) */}
          <SpotlightCard innerClassName="p-6 space-y-5">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              {tr('Submitted & Received Reviews', 'Avis Envoyés & Reçus', 'التقييمات المرسلة والمستلمة')} ({reviews.length})
            </h2>
            {reviews.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                {tr('No reviews submitted or received yet.', 'Aucun avis envoyé ou reçu pour le moment.', 'لا توجد تقييمات مرسلة أو مستلمة بعد.')}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {reviews.map((r) => {
                  const submittedByMe = r.reviewer_id === user?.id;
                  return (
                    <div key={r.id} className="rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 p-4 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {r.item?.title || 'LOOPA Rental'}{' '}
                          <span className="font-normal text-slate-400">
                            ({submittedByMe
                              ? `${tr('You reviewed', 'Vous avez évalué', 'قيّمت')} ${r.reviewee?.full_name || 'User'}`
                              : `${tr('From', 'De', 'من')} ${r.reviewer?.full_name || 'User'}`})
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-amber-400 font-mono font-bold shrink-0">
                          <Star className="w-3.5 h-3.5 fill-amber-400" /> {r.rating}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{r.comment}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </SpotlightCard>
        </div>
      )}

      {/* TAB 4: Wallet & Payouts */}
      {activeTab === 'wallet' && <WalletPage embedded />}

      {/* TAB 5: Dedicated Live Notifications View */}
      {activeTab === 'notifications' && (() => {
        const displayedNotifications =
          notifFilter === 'unread' ? notifications.filter((n) => !n.is_read) : notifications;

        return (
          <SpotlightCard innerClassName="p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#F97316]/15 border border-[#F97316]/30 flex items-center justify-center text-[#F97316] shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                      {tr('Live Notifications', 'Notifications en Direct', 'الإشعارات المباشرة')}
                    </h2>
                    {unreadCount > 0 && (
                      <span className="rounded-full bg-[#E84393] px-2.5 py-0.5 text-[11px] font-mono font-bold text-white">
                        {unreadCount}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr(
                      'Booking updates, KYC decisions, admin review requests, and loyalty rewards.',
                      'Mises à jour de réservation, décisions KYC, demandes de modification et récompenses.',
                      'تحديثات الحجوزات، قرارات التوثيق، طلبات الإدارة ونقاط المكافآت.'
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-full p-1 glass-pill">
                  {[
                    { id: 'all', label: `${tr('All', 'Tout', 'الكل')} (${notifications.length})` },
                    { id: 'unread', label: `${t('unread')} (${unreadCount})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setNotifFilter(f.id)}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                        notifFilter === f.id
                          ? 'bg-loop-gradient text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1.5 rounded-full glass-pill px-3.5 py-1.5 text-xs font-bold text-[#E84393] hover:border-[#E84393]"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    {t('markAllRead')}
                  </button>
                )}
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllNotifications}
                    className="inline-flex items-center gap-1.5 rounded-full glass-pill px-3.5 py-1.5 text-xs font-bold text-slate-500 dark:text-slate-300 hover:text-rose-500 hover:border-rose-500/40 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {tr('Clear All', 'Tout effacer', 'مسح الكل')}
                  </button>
                )}
              </div>
            </div>

            {displayedNotifications.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/10 py-14 px-6 text-center space-y-2">
                <Bell className="w-8 h-8 mx-auto text-slate-400 opacity-50" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {notifFilter === 'unread' ? t('noUnreadNotifications') : t('noNotifications')}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {displayedNotifications.map((n) => {
                  const payload = n.payload || {};
                  const formatted = formatNotificationDisplay(n, tr);
                  const showAvatar = Boolean(formatted.isChat || formatted.isReview);
                  const isGroupNotif =
                    String(n.type || '').startsWith('group_rental') &&
                    (payload.invite_token || payload.group_rental_id);
                  const cardToneClass = n.is_read
                    ? 'border-slate-200/70 dark:border-white/5 bg-slate-50/60 dark:bg-white/[0.02] opacity-85 hover:opacity-100'
                    : 'border-[#E84393]/35 bg-[#E84393]/[0.06] hover:bg-[#E84393]/10';

                  const cardInner = (
                    <div className="flex items-start gap-3">
                      {showAvatar && (
                        <div className="relative shrink-0 mt-0.5">
                          <UserAvatar
                            src={formatted.senderAvatarUrl}
                            name={formatted.senderName}
                            sizeClass="w-9 h-9"
                            textClass="font-bold text-xs"
                            imgClassName="border border-slate-200 dark:border-white/15"
                          />
                          {!n.is_read && (
                            <span className="absolute -top-0.5 -end-0.5 w-2.5 h-2.5 rounded-full bg-[#E84393] ring-2 ring-white dark:ring-[#12151F]" />
                          )}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            {!n.is_read && !showAvatar && (
                              <span className="w-2 h-2 rounded-full bg-[#E84393] shrink-0" />
                            )}
                            <p className="font-bold text-sm text-slate-900 dark:text-white">
                              {formatted.title}
                            </p>
                            {formatted.badgeLabel && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  formatted.isReview
                                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                    : 'bg-[#E84393]/15 text-[#E84393]'
                                }`}
                              >
                                {formatted.isReview && <Star className="w-2.5 h-2.5 fill-current" />}
                                {formatted.badgeLabel}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[11px] font-mono text-slate-400">
                              {n.created_at ? new Date(n.created_at).toLocaleString() : ''}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                dismissNotification(n.id);
                              }}
                              aria-label={tr('Dismiss notification', 'Supprimer', 'إزالة الإشعار')}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {formatted.body && (
                          <p className="text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                            {formatted.body}
                          </p>
                        )}
                      </div>
                    </div>
                  );

                  if (isGroupNotif) {
                    return (
                      <div
                        key={n.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          if (!n.is_read) markOneRead(n.id);
                          if (n.type === 'group_rental_invite' && payload.invite_token) {
                            setModalInviteToken(String(payload.invite_token));
                            setModalGroupId(null);
                          } else if (payload.group_rental_id) {
                            setModalGroupId(String(payload.group_rental_id));
                            setModalInviteToken(null);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.currentTarget.click();
                          }
                        }}
                        className={`w-full text-start block rounded-2xl p-4 border text-xs transition-colors cursor-pointer ${cardToneClass}`}
                      >
                        {cardInner}
                      </div>
                    );
                  }

                  return (
                    <Link
                      key={n.id}
                      to={formatted.targetUrl || '/dashboard?tab=active-loops'}
                      onClick={() => {
                        if (!n.is_read) markOneRead(n.id);
                      }}
                      className={`block rounded-2xl p-4 border text-xs transition-colors ${cardToneClass}`}
                    >
                      {cardInner}
                    </Link>
                  );
                })}
              </div>
            )}
          </SpotlightCard>
        );
      })()}
      <GroupInviteModal
        open={Boolean(modalInviteToken || modalGroupId)}
        inviteToken={modalInviteToken}
        groupRentalId={modalGroupId}
        onClose={() => {
          setModalInviteToken(null);
          setModalGroupId(null);
        }}
        onUpdated={refetchBookings}
      />
    </div>
  );
}

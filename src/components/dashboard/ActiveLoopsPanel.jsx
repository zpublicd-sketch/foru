import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Compass,
  KeyRound,
  Lock,
  MapPin,
  MessageSquare,
  Receipt,
  Search,
  Send,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { useRealtimeChat } from '../../hooks/useRealtimeChat';
import { supabase, uploadToBucket } from '../../lib/supabase';
import { SpotlightCard } from '../ui/SpotlightCard';
import { BeforeAfterSlider } from '../ui/BeforeAfterSlider';
import { GroupInviteModal } from '../booking/GroupInviteModal';

const ACTIVE_STATUSES = ['pending', 'pending_hold', 'confirmed', 'handover_verified', 'active', 'return_verified', 'disputed'];

function formatCountdown(endDateStr, status, nowMs) {
  if (status === 'completed') return { label: 'Completed', tone: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30' };
  if (status === 'cancelled') return { label: 'Cancelled', tone: 'text-slate-400 bg-white/5 border-white/10' };
  if (!endDateStr) return { label: 'Flexible window', tone: 'text-sky-400 bg-sky-500/15 border-sky-500/30' };

  const endMs = new Date(`${endDateStr}T23:59:59`).getTime();
  if (Number.isNaN(endMs)) return { label: endDateStr, tone: 'text-sky-400 bg-sky-500/15 border-sky-500/30' };

  const diffMs = endMs - nowMs;
  if (diffMs <= 0) {
    const overdueDays = Math.max(1, Math.floor(Math.abs(diffMs) / 86400000));
    return { label: `Return due (${overdueDays}d overdue)`, tone: 'text-rose-400 bg-rose-500/15 border-rose-500/30' };
  }

  const totalHours = Math.floor(diffMs / 3600000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days >= 1) {
    return { label: `${days}d ${hours}h left`, tone: 'text-amber-400 bg-amber-500/15 border-amber-500/30' };
  }
  const mins = Math.max(1, Math.floor((diffMs % 3600000) / 60000));
  return { label: `${hours}h ${mins}m left`, tone: 'text-[#F97316] bg-[#F97316]/15 border-[#F97316]/30' };
}

export function ActiveLoopsPanel({ bookings, refetch }) {
  const [searchParams] = useSearchParams();
  const { user, refreshProfile } = useAuth();
  const { tr } = useLanguage();
  const { addToast } = useToast();

  const milestones = [
    { id: 'pending', label: tr('01. Pending / Approved', '01. En attente / Approuvé', '01. معلق / موافق عليه') },
    { id: 'handover', label: tr('02. Before Log & OTP', '02. État des lieux & OTP', '02. المعاينة ورمز التسليم') },
    { id: 'active', label: tr('03. Active Rental', '03. Location Active', '03. كراء نشط') },
    { id: 'returned', label: tr('04. Returned & Verified', '04. Retourné & Vérifié', '04. تم الإرجاع والتأكيد') },
    { id: 'completed', label: tr('05. Completed / Payout', '05. Terminé / Paiement', '05. مكتمل / دفع الأرباح') },
  ];

  const deepLinkBookingId = searchParams.get('booking') || '';
  const [roleFilter, setRoleFilter] = useState('all'); // 'all' | 'renter' | 'owner'
  const [searchCode, setSearchCode] = useState('');
  const [selectedId, setSelectedId] = useState(deepLinkBookingId);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [conditionLogs, setConditionLogs] = useState([]);
  const [bookingOtps, setBookingOtps] = useState({ handover_otp: null, return_otp: null });
  const [otpInput, setOtpInput] = useState('');
  const [chatText, setChatText] = useState('');
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeDesc, setDisputeDesc] = useState('');
  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [uploadingStage, setUploadingStage] = useState('');
  const [uploadingChatImg, setUploadingChatImg] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState(null);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [pickupInstruction, setPickupInstruction] = useState('');
  const [loadingPickupNote, setLoadingPickupNote] = useState(false);

  useEffect(() => {
    if (deepLinkBookingId) setSelectedId(deepLinkBookingId);
  }, [deepLinkBookingId]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const isOngoing = ACTIVE_STATUSES.includes(b.status) || b.id === deepLinkBookingId;
      if (!isOngoing) return false;
      if (roleFilter === 'renter' && b.renter_id !== user?.id) return false;
      if (roleFilter === 'owner' && b.owner_id !== user?.id) return false;
      if (searchCode.trim() && !b.booking_code?.toLowerCase().includes(searchCode.trim().toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [bookings, deepLinkBookingId, roleFilter, searchCode, user?.id]);

  const activeBooking =
    filteredBookings.find((b) => b.id === selectedId) || filteredBookings[0] || null;

  const { messages, sendMessage } = useRealtimeChat({
    bookingId: activeBooking?.id,
    currentUserId: user?.id,
  });

  useEffect(() => {
    setReviewSubmitted(false);
    setBookingOtps({ handover_otp: null, return_otp: null });
    setActiveGroupId(null);
    if (!supabase || !activeBooking?.id || !activeBooking?.is_group_rental) return;
    supabase
      .from('group_rentals')
      .select('id')
      .eq('booking_id', activeBooking.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.id) setActiveGroupId(data.id);
      });
    if (!activeBooking?.id || !supabase) {
      setConditionLogs([]);
      return undefined;
    }

    if (user?.id === activeBooking.renter_id) {
      supabase
        .rpc('get_my_booking_otps', { p_booking_id: activeBooking.id })
        .then(({ data: otpData }) => {
          if (otpData?.ok) {
            setBookingOtps({
              handover_otp: otpData.handover_otp || null,
              return_otp: otpData.return_otp || null,
            });
          }
        });
    }

    const loadLogs = async () => {
      const { data } = await supabase
        .from('condition_logs')
        .select('*')
        .eq('booking_id', activeBooking.id)
        .order('created_at', { ascending: false });
      setConditionLogs(data || []);
    };
    loadLogs();

    const subId = Math.random().toString(36).slice(2, 8);
    const channel = supabase
      .channel(`cond-logs-${activeBooking.id}-${subId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'condition_logs', filter: `booking_id=eq.${activeBooking.id}` },
        (payload) => {
          setConditionLogs((prev) => [payload.new, ...prev]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeBooking?.id]);

  const beforePhoto = conditionLogs.find((c) => c.stage === 'before')?.photo_url || '';

  // Fetch isolated private pickup instructions ONLY for confirmed/active self-pickup bookings
  useEffect(() => {
    let active = true;
    const isConfirmedSelfPickup =
      Boolean(supabase) &&
      Boolean(activeBooking?.item_id) &&
      ['confirmed', 'active'].includes(activeBooking?.status) &&
      !activeBooking?.delivery_requested;

    if (!isConfirmedSelfPickup) {
      setPickupInstruction('');
      setLoadingPickupNote(false);
      return undefined;
    }

    setLoadingPickupNote(true);
    supabase
      .from('item_pickup_instructions')
      .select('pickup_note')
      .eq('item_id', activeBooking.item_id)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        setPickupInstruction(data?.pickup_note || '');
        setLoadingPickupNote(false);
      })
      .catch(() => {
        if (!active) return;
        setPickupInstruction('');
        setLoadingPickupNote(false);
      });

    return () => {
      active = false;
    };
  }, [activeBooking?.id, activeBooking?.item_id, activeBooking?.status, activeBooking?.delivery_requested]);
  const afterPhoto = conditionLogs.find((c) => c.stage === 'after')?.photo_url || '';

  const handleUploadCondition = async (stage, e) => {
    const file = e.target.files?.[0];
    if (!file || !activeBooking || !user || !supabase) return;
    setUploadingStage(stage);
    try {
      const photoUrl = await uploadToBucket('condition-logs', file, activeBooking.id);
      await supabase.from('condition_logs').insert({
        booking_id: activeBooking.id,
        stage,
        uploaded_by: user.id,
        photo_url: photoUrl,
        notes: `${stage === 'before' ? 'Before handover' : 'After return'} timestamped inspection photo.`,
      });
      addToast({ title: `${stage === 'before' ? 'Before' : 'After'} condition photo logged`, type: 'success' });
    } catch (err) {
      addToast({ title: 'Photo upload failed', description: err.message, type: 'error' });
    } finally {
      setUploadingStage('');
    }
  };

  const handleVerifyOtp = async (mode) => {
    if (!activeBooking || !supabase || busyAction) return;
    const cleanOtp = otpInput.trim();
    if (!/^\d{4}$/.test(cleanOtp)) {
      addToast({ title: 'Enter a valid 4-digit OTP', type: 'error' });
      return;
    }
    setBusyAction(true);
    const rpcName = mode === 'handover' ? 'verify_handover_otp' : 'verify_return_otp';
    const { data, error } = await supabase.rpc(rpcName, {
      p_booking_id: activeBooking.id,
      p_otp: cleanOtp,
    });
    setBusyAction(false);
    if (error || !data?.ok) {
      addToast({
        title: 'OTP Verification Failed',
        description: error?.message || data?.error || 'Check the 4-digit code.',
        type: 'error',
      });
      return;
    }
    setOtpInput('');
    await refetch();
    await refreshProfile();
    addToast({
      title: mode === 'handover' ? 'Handover Verified — Loop Active!' : 'Return Confirmed — Escrow & Points Released!',
      type: 'success',
    });
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!activeBooking || !user || !chatText.trim() || busyAction) return;
    setBusyAction(true);
    const receiverId = user.id === activeBooking.renter_id ? activeBooking.owner_id : activeBooking.renter_id;
    await sendMessage({ senderId: user.id, receiverId, content: chatText });
    setChatText('');
    setBusyAction(false);
  };

  const handleUploadChatImage = async (e) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file || !activeBooking || !user || uploadingChatImg) return;
    setUploadingChatImg(true);
    try {
      const photoUrl = await uploadToBucket('chat-attachments', file, activeBooking.id);
      const receiverId = user.id === activeBooking.renter_id ? activeBooking.owner_id : activeBooking.renter_id;
      await sendMessage({ senderId: user.id, receiverId, content: `[IMG]${photoUrl}` });
      addToast({ title: 'Photo sent in chat', type: 'success' });
    } catch (err) {
      addToast({ title: 'Image upload failed', description: err.message, type: 'error' });
    } finally {
      setUploadingChatImg(false);
      inputEl.value = '';
    }
  };

  const handleOpenDispute = async (e) => {
    e.preventDefault();
    if (!activeBooking || !user || !supabase || busyAction) return;
    setBusyAction(true);
    const { error } = await supabase.from('disputes').insert({
      booking_id: activeBooking.id,
      opened_by: user.id,
      reason: disputeReason || 'Condition Discrepancy',
      description: disputeDesc,
    });
    if (error) {
      setBusyAction(false);
      addToast({ title: 'Could not open dispute', description: error.message, type: 'error' });
      return;
    }
    await supabase.from('bookings').update({ status: 'disputed' }).eq('id', activeBooking.id);
    setBusyAction(false);
    setShowDisputeForm(false);
    setDisputeReason('');
    setDisputeDesc('');
    await refetch();
    addToast({
      title: 'Dispute Submitted to LOOPA Protection',
      description: 'Attached Before/After condition logs for Admin review.',
      type: 'info',
    });
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!activeBooking || !user || !supabase || busyAction) return;
    setBusyAction(true);
    const revieweeId = user.id === activeBooking.renter_id ? activeBooking.owner_id : activeBooking.renter_id;
    const { error } = await supabase.from('reviews').insert({
      booking_id: activeBooking.id,
      item_id: activeBooking.item_id,
      reviewer_id: user.id,
      reviewee_id: revieweeId,
      rating: reviewRating,
      comment: reviewComment.trim(),
    });
    setBusyAction(false);
    if (error) {
      addToast({ title: 'Could not submit review', description: error.message, type: 'error' });
      return;
    }
    setReviewSubmitted(true);
    setReviewComment('');
    addToast({ title: `${reviewRating}★ Review Published!`, type: 'success' });
  };

  const activeStepIdx = !activeBooking
    ? 0
    : activeBooking.status === 'completed'
      ? 4
      : activeBooking.status === 'return_verified'
        ? 3
        : activeBooking.status === 'active' || activeBooking.status === 'handover_verified'
          ? 2
          : beforePhoto || activeBooking.status === 'confirmed'
            ? 1
            : 0;

  return (
    <div className="space-y-5">
      {/* Sub-filter Toggle (All | Renting | Lending) + Booking Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-full p-1 glass-pill self-start">
          {[
            { id: 'all', label: tr('All', 'Tout') },
            { id: 'renter', label: tr('Renting', 'Locations') },
            { id: 'owner', label: tr('Lending', 'Prêts') },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setRoleFilter(f.id)}
              className={`relative px-4 py-1.5 rounded-full text-xs font-bold transition-colors ${
                roleFilter === f.id ? 'text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {roleFilter === f.id && (
                <motion.span
                  layoutId="activeLoopsFilterPill"
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  className="absolute inset-0 rounded-full bg-loop-gradient z-0"
                />
              )}
              <span className="relative z-10">{f.label}</span>
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-2.5" />
          <input
            type="text"
            value={searchCode}
            onChange={(e) => setSearchCode(e.target.value)}
            placeholder={tr('Search Booking ID (LP-...)', 'Chercher N° Réservation (LP-...)', 'ابحث برقم الحجز (LP-...)')}
            className="w-full rounded-full glass-pill ps-10 pe-4 py-2 text-xs font-mono focus:outline-none focus:border-[#E84393]"
          />
        </div>
      </div>

      {/* Live Active Rental & Lending Selector Cards */}
      {filteredBookings.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredBookings.map((b) => {
            const isRenter = b.renter_id === user?.id;
            const countdown = formatCountdown(b.end_date, b.status, nowMs);
            const selected = activeBooking?.id === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedId(b.id)}
                className={`rounded-2xl p-3.5 text-start border transition-all space-y-2 ${
                  selected
                    ? 'border-[#E84393] bg-[#E84393]/10 shadow-glow'
                    : 'glass-pill hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-[#F97316]">{b.booking_code}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      isRenter ? 'bg-sky-500/15 text-sky-400' : 'bg-emerald-500/15 text-emerald-400'
                    }`}
                  >
                    {isRenter ? 'Renting' : 'Lending'}
                  </span>
                </div>
                <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                  {b.item?.title || 'Rental Item'}
                </p>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono ${countdown.tone}`}>
                    <Clock className="w-3 h-3" /> {countdown.label}
                  </span>
                  <span className="font-mono text-slate-400 capitalize">{(b.status || '').replace('_', ' ')}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {!activeBooking ? (
        <SpotlightCard innerClassName="p-8 sm:p-10 text-center space-y-4">
          <p className="font-display font-bold text-xl text-slate-900 dark:text-white">
            {tr(
              `No ${roleFilter === 'all' ? 'active' : roleFilter === 'renter' ? 'renting' : 'lending'} loops right now`,
              'Aucune location active pour le moment',
              'لا توجد حجوزات نشطة حالياً'
            )}
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            {tr(
              'Book an item from the Marketplace or list idle gear to track live OTP handovers, condition logs, and escrow payouts here.',
              'Réservez un article sur le Marketplace ou publiez du matériel pour suivre les codes OTP, états des lieux et paiements.',
              'احجز معدات من السوق أو اعرض أغراضك هنا لتتبع رموز التسليم OTP وحالة المنتج والضمان المالي.'
            )}
          </p>
          <div className="pt-1">
            <Link
              to="/marketplace"
              className="inline-flex items-center gap-2 rounded-full bg-loop-gradient px-5 py-2.5 text-xs font-bold text-white shadow-glow"
            >
              <Compass className="w-4 h-4" /> {tr('Explore Marketplace', 'Explorer le Marché', 'استكشف السوق')}
            </Link>
          </div>
        </SpotlightCard>
      ) : (
        <>
          {/* 4-Step Animated Milestone Tracker */}
          <SpotlightCard className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-[#F97316]">{activeBooking.booking_code}</span>
                  <span className="text-[11px] font-mono text-slate-400">
                    ({activeBooking.start_date} → {activeBooking.end_date})
                  </span>
                </div>
                <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                  {activeBooking.item?.title}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(() => {
                  const countdown = formatCountdown(activeBooking.end_date, activeBooking.status, nowMs);
                  return (
                    <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-mono font-bold ${countdown.tone}`}>
                      <Clock className="w-3.5 h-3.5" /> {countdown.label}
                    </span>
                  );
                })()}
                <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-1 text-xs font-mono font-bold text-emerald-400 uppercase">
                  {(activeBooking.status || '').replace('_', ' ')}
                </span>
                {activeBooking.is_group_rental && activeGroupId && (
                  <button
                    type="button"
                    onClick={() => setGroupModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 border border-sky-500/30 px-3.5 py-1 text-xs font-bold text-sky-400 hover:bg-sky-500/25"
                  >
                    <Users className="w-3.5 h-3.5" />
                    {tr('Manage Group Split', 'Gérer le Groupe', 'إدارة الحجز الجماعي')}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {milestones.map((m, idx) => {
                const isDisputed = activeBooking.status === 'disputed';
                const done = !isDisputed && idx <= activeStepIdx;
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0.7 }}
                    animate={{ opacity: 1 }}
                    className={`rounded-2xl p-3 border ${
                      isDisputed && idx === 4
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                        : done
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-slate-200 dark:border-white/10 text-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-bold">
                        {isDisputed && idx === 4 ? tr('05. Disputed', '05. Litige', '05. نزاع قيد الحل') : m.label}
                      </span>
                      {isDisputed && idx === 4 ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      ) : done ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : null}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </SpotlightCard>

          {/* Secure Pickup Instructions (Unlocked after confirmation for self-pickup bookings) */}
          {['confirmed', 'active'].includes(activeBooking.status) &&
            !activeBooking.delivery_requested &&
            (loadingPickupNote || pickupInstruction) && (
              <SpotlightCard
                hoverLift={false}
                innerClassName="p-4 sm:p-5 flex flex-wrap items-start justify-between gap-3 border-emerald-500/25"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                        {tr('Pickup Instructions', 'Instructions de Retrait', 'تعليمات الاستلام')}
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-400">
                        <Lock className="w-3 h-3" />
                        {tr('Unlocked After Confirmation', 'Débloqué après confirmation', 'مفتوحة بعد تأكيد الحجز')}
                      </span>
                    </div>
                    {loadingPickupNote ? (
                      <p className="text-xs text-slate-400">
                        {tr('Unlocking secure handoff note...', 'Chargement des instructions...', 'جاري تحميل تعليمات الاستلام...')}
                      </p>
                    ) : (
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed break-words">
                        {pickupInstruction}
                      </p>
                    )}
                  </div>
                </div>
              </SpotlightCard>
            )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Interactive Before/After Condition Slider + OTP Verification */}
            <div className="lg:col-span-7 space-y-5">
              <SpotlightCard innerClassName="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                      Interactive Before / After Condition Slider
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Drag slider to compare handover vs return condition
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl glass-pill px-3 py-1.5 text-xs font-semibold hover:border-[#E84393]">
                      <Camera className="w-3.5 h-3.5 text-[#F97316]" />
                      {uploadingStage === 'before' ? 'Uploading...' : 'Log Before'}
                      <input type="file" accept="image/*" onChange={(e) => handleUploadCondition('before', e)} className="hidden" />
                    </label>
                    <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl glass-pill px-3 py-1.5 text-xs font-semibold hover:border-emerald-400">
                      <Camera className="w-3.5 h-3.5 text-emerald-400" />
                      {uploadingStage === 'after' ? 'Uploading...' : 'Log After'}
                      <input type="file" accept="image/*" onChange={(e) => handleUploadCondition('after', e)} className="hidden" />
                    </label>
                  </div>
                </div>

                <BeforeAfterSlider beforeUrl={beforePhoto} afterUrl={afterPhoto} />
              </SpotlightCard>

              {/* 4-Digit OTP Handover & Return Verification */}
              <SpotlightCard innerClassName="p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-lg flex items-center gap-2">
                    <KeyRound className="w-5 h-5 text-[#E84393]" /> 4-Digit OTP Handover & Return
                  </h3>
                  <div className="text-xs font-mono text-slate-400">
                    {user?.id === activeBooking.renter_id && (bookingOtps.handover_otp || bookingOtps.return_otp) && (
                      <span>
                        {bookingOtps.handover_otp && (
                          <>
                            Your Handover OTP: <strong className="text-white">{bookingOtps.handover_otp}</strong>
                          </>
                        )}
                        {bookingOtps.handover_otp && bookingOtps.return_otp ? ' • ' : ''}
                        {bookingOtps.return_otp && (
                          <>
                            Return OTP: <strong className="text-emerald-400">{bookingOtps.return_otp}</strong>
                          </>
                        )}
                      </span>
                    )}
                  </div>
                </div>

                {activeBooking.status !== 'completed' ? (
                  activeBooking.status === 'pending' ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs">
                      <span className="text-amber-600 dark:text-amber-200 font-semibold">
                        {tr(
                          'Waiting for owner approval before Handover OTP can be verified.',
                          'En attente d’approbation du propriétaire avant vérification OTP.',
                          'بانتظار موافقة المالك قبل تفعيل التحقق برمز التسليم OTP.'
                        )}
                      </span>
                      {user?.id === activeBooking.owner_id && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={async () => {
                            setBusyAction(true);
                            const { error } = await supabase
                              .from('bookings')
                              .update({ status: 'confirmed' })
                              .eq('id', activeBooking.id);
                            setBusyAction(false);
                            if (error) {
                              addToast({ title: 'Could not approve booking', description: error.message, type: 'error' });
                              return;
                            }
                            await refetch();
                            addToast({ title: 'Booking approved — ready for Handover OTP!', type: 'success' });
                          }}
                          className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                        >
                          {tr('Approve Booking', 'Approuver', 'الموافقة على الحجز')}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="text"
                        maxLength={4}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value)}
                        placeholder="Enter 4-digit OTP"
                        className="flex-1 rounded-xl bg-slate-100 dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-4 py-2.5 text-center font-mono text-lg tracking-[0.4em]"
                      />
                      {['confirmed', 'approved'].includes(activeBooking.status) ? (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => handleVerifyOtp('handover')}
                          className="rounded-xl bg-loop-gradient px-6 py-2.5 text-xs font-bold text-white shadow-glow disabled:opacity-50"
                        >
                          Verify Handover OTP
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => handleVerifyOtp('return')}
                          className="rounded-xl bg-emerald-500 px-6 py-2.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                        >
                          Verify Return OTP & Release Escrow
                        </button>
                      )}
                    </div>
                  )
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 space-y-1.5 text-xs">
                      <p className="font-bold text-emerald-400 flex items-center gap-1.5">
                        <Receipt className="w-4 h-4" /> Proof of Return Receipt ({activeBooking.proof_receipt?.receipt_no || 'VERIFIED'})
                      </p>
                      <p className="text-slate-300">
                        Owner Payout Released: <strong className="font-mono">{activeBooking.proof_receipt?.owner_payout_mad ?? 0} MAD</strong> • Deposit Refunded:{' '}
                        <strong className="font-mono">{activeBooking.deposit_mad ?? 0} MAD</strong> • Points Credited:{' '}
                        <strong className="font-mono text-amber-400">+{activeBooking.points_earned ?? 0} PTS</strong>
                      </p>
                    </div>

                    {!reviewSubmitted ? (
                      <form onSubmit={handleSubmitReview} className="rounded-2xl bg-slate-100 dark:bg-white/5 p-4 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold">Rate & Review Counterparty</span>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setReviewRating(s)}
                                aria-label={`Rate ${s} stars`}
                              >
                                <Star
                                  className={`w-4 h-4 ${s <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-slate-400'}`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                        <input
                          type="text"
                          required
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Share how the handover and item condition went..."
                          className="w-full rounded-xl bg-white dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-3 py-2 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={busyAction}
                          className="rounded-xl bg-loop-gradient px-4 py-2 text-xs font-bold text-white"
                        >
                          Submit {reviewRating}★ Review
                        </button>
                      </form>
                    ) : (
                      <p className="text-xs font-semibold text-emerald-400">
                        Thank you! Your review is now visible on their public profile.
                      </p>
                    )}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex items-center justify-between">
                  <span className="text-xs text-slate-400 flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" /> Protected by LOOPA Escrow
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDisputeForm((s) => !s)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400 hover:underline"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" /> Report Issue / Open Dispute
                  </button>
                </div>

                {showDisputeForm && (
                  <form onSubmit={handleOpenDispute} className="space-y-3 pt-2">
                    <input
                      type="text"
                      required
                      value={disputeReason}
                      onChange={(e) => setDisputeReason(e.target.value)}
                      placeholder="Issue summary (e.g., Minor lens scratch)"
                      className="w-full rounded-xl bg-slate-100 dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-3.5 py-2 text-xs"
                    />
                    <textarea
                      rows={2}
                      required
                      value={disputeDesc}
                      onChange={(e) => setDisputeDesc(e.target.value)}
                      placeholder="Describe the issue referencing your Before/After condition logs..."
                      className="w-full rounded-xl bg-slate-100 dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-3.5 py-2 text-xs"
                    />
                    <button type="submit" className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white">
                      Submit Dispute to LOOPA Protection
                    </button>
                  </form>
                )}
              </SpotlightCard>
            </div>

            {/* Right: Real-Time In-App Chat */}
            <SpotlightCard className="lg:col-span-5 h-[560px]" innerClassName="p-6 flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/10">
                <h3 className="font-display font-bold text-base flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#F97316]" /> Real-Time Handover Chat
                </h3>
                <span className="text-[10px] font-mono text-emerald-400">● Live WebSocket</span>
              </div>

              <div className="flex-1 overflow-y-auto py-4 space-y-3 pr-1">
                {messages.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-10">
                    Coordinate your Casablanca meetup neighborhood or delivery timing here.
                  </p>
                ) : (
                  messages.map((m) => {
                    const isMine = m.sender_id === user?.id;
                    const timeStr = m.created_at
                      ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : '';
                    const showReadReceipt = isMine && !m.is_admin_message && m.message_type !== 'otp_event';
                    return (
                      <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs ${
                            m.message_type === 'otp_event'
                              ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                              : isMine
                                ? 'bg-loop-gradient text-white'
                                : 'bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          <p>
                            {m.content?.startsWith('[IMG]') ? (
                              <a
                                href={m.content.slice(5)}
                                target="_blank"
                                rel="noreferrer"
                                className="block overflow-hidden rounded-xl border border-white/15"
                              >
                                <img
                                  src={m.content.slice(5)}
                                  alt="Chat attachment"
                                  loading="lazy"
                                  decoding="async"
                                  className="max-h-44 w-full object-cover"
                                />
                              </a>
                            ) : (
                              m.content
                            )}
                          </p>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 px-1 text-[10px] font-mono text-slate-400">
                          <span>{timeStr}</span>
                          {showReadReceipt && (
                            <span className={`inline-flex items-center gap-0.5 font-semibold ${m.is_read ? 'text-sky-400' : 'text-slate-400'}`}>
                              {m.is_read ? (
                                <>
                                  <CheckCheck className="w-3 h-3" /> {tr('Seen', 'Vu', 'مقروءة')}
                                </>
                              ) : (
                                <>
                                  <Check className="w-3 h-3" /> {tr('Delivered', 'Distribué', 'تم الإرسال')}
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleSendChat} className="pt-3 border-t border-slate-200 dark:border-white/10 flex gap-2">
                <label
                  title="Attach photo (max 5 MB)"
                  className={`cursor-pointer inline-flex items-center justify-center rounded-xl bg-slate-100 dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-3 py-2 text-slate-500 hover:text-[#E84393] transition-colors ${
                    uploadingChatImg ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  <Camera className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                    disabled={uploadingChatImg}
                    onChange={handleUploadChatImage}
                    className="hidden"
                  />
                </label>
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Message counterparty..."
                  className="flex-1 rounded-xl bg-slate-100 dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-3.5 py-2 text-xs focus:outline-none focus:border-[#E84393]"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-loop-gradient px-3.5 py-2 text-white"
                  aria-label="Send message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </SpotlightCard>
          </div>
        </>
      )}
      <GroupInviteModal
        open={groupModalOpen && Boolean(activeGroupId)}
        groupRentalId={activeGroupId}
        onClose={() => setGroupModalOpen(false)}
        onUpdated={refetch}
      />
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Calendar as CalendarIcon,
  CheckCircle2,
  Copy,
  Flag,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  Users,
} from 'lucide-react';
import { fetchPublicProfilesMap, supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { useRealtimeBookings } from '../hooks/useRealtimeBookings';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { PageLoader } from '../components/ui/PageLoader';
import { ModernDatePicker } from '../components/ui/ModernDatePicker';
import {
  CATEGORIES,
  DEFAULT_DELIVERY_FEE_MAD,
  calculateRentalBreakdown,
  enumerateDateRange,
  generateBookingCode,
  generateOtp4,
  getItemStatusMeta,
  requiresModerationReview,
} from '../utils/loopaLogic';
import { topUpWallet } from '../utils/walletHelpers';

export function ItemDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile, isAdmin, refreshProfile } = useAuth();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { lang, isRtl, tr } = useLanguage();
  const { addToast } = useToast();
  const { bookings: itemBookings } = useRealtimeBookings({ itemId: id });
  const [recharging, setRecharging] = useState(false);

  const [item, setItem] = useState(null);
  const [ownerReviews, setOwnerReviews] = useState([]);
  const [itemReviews, setItemReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activePhoto, setActivePhoto] = useState(0);
  const [modeTab, setModeTab] = useState('rent'); // 'rent' | 'resell'

  const currencyUnit = tr('MAD', 'MAD', 'درهم');
  const catObj = CATEGORIES.find((c) => c.id === item?.category);
  const categoryLabel = catObj
    ? lang === 'fr'
      ? catObj.frLabel
      : lang === 'ar'
        ? catObj.arLabel
        : catObj.label
    : item?.category;
  const conditionLabel =
    {
      New: tr('New', 'Neuf', 'جديد'),
      Mint: tr('Mint', 'Comme neuf', 'ممتاز كالجديد'),
      Good: tr('Good', 'Bon état', 'حالة جيدة'),
      Fair: tr('Fair', 'Acceptable', 'مقبول'),
    }[item?.condition] || item?.condition;

  // Review Form State
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewComment, setNewReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Report Listing State
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportCategory, setReportCategory] = useState('Fake or misleading photos');
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);

  // Smart Calendar & Booking State
  const today = new Date().toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [deliveryRequested, setDeliveryRequested] = useState(false);

  // Group Rental Split State
  const [isGroupRental, setIsGroupRental] = useState(false);
  const [groupEmailsText, setGroupEmailsText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase || !id) {
        setLoading(false);
        return;
      }
      const { data: itemRow } = await supabase
        .from('items')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (active) {
        let enrichedItem = itemRow || null;
        if (itemRow?.owner_id) {
          const [ownerMap, ownerRevRes, itemRevRes] = await Promise.all([
            fetchPublicProfilesMap([itemRow.owner_id]),
            supabase
              .from('reviews')
              .select('*')
              .eq('reviewee_id', itemRow.owner_id)
              .order('created_at', { ascending: false })
              .limit(5),
            supabase
              .from('reviews')
              .select('*')
              .eq('item_id', itemRow.id)
              .order('created_at', { ascending: false }),
          ]);
          enrichedItem = { ...itemRow, owner: ownerMap[itemRow.owner_id] || null };
          const rawOwnerRevs = ownerRevRes.data || [];
          const rawItemRevs = itemRevRes.data || [];
          const reviewerIds = [...rawOwnerRevs, ...rawItemRevs].map((r) => r.reviewer_id);
          const reviewerMap = await fetchPublicProfilesMap(reviewerIds);
          setOwnerReviews(rawOwnerRevs.map((r) => ({ ...r, reviewer: reviewerMap[r.reviewer_id] || null })));
          setItemReviews(rawItemRevs.map((r) => ({ ...r, reviewer: reviewerMap[r.reviewer_id] || null })));
        }
        setItem(enrichedItem);
        setLoading(false);
      }
    }
    load();

    if (!supabase || !id) {
      return () => {
        active = false;
      };
    }

    const subId = Math.random().toString(36).slice(2, 8);
    const channel = supabase
      .channel(`item-live-${id}-${subId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'items', filter: `id=eq.${id}` },
        (payload) => {
          if (!active || !payload.new) return;
          setItem((prev) => (prev ? { ...prev, ...payload.new } : payload.new));
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'items', filter: `id=eq.${id}` },
        () => {
          if (active) setItem(null);
        }
      )
      .subscribe();

    const onFocus = () => {
      if (document.visibilityState !== 'hidden') load();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);

    return () => {
      active = false;
      supabase.removeChannel(channel);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [id]);

  // Real-time locked dates from active bookings + owner's blocked_dates
  const lockedDatesSet = useMemo(() => {
    const set = new Set(Array.isArray(item?.blocked_dates) ? item.blocked_dates : []);
    itemBookings
      .filter((b) => !['cancelled', 'completed'].includes(b.status))
      .forEach((b) => {
        enumerateDateRange(b.start_date, b.end_date).forEach((d) => set.add(d));
      });
    return set;
  }, [item?.blocked_dates, itemBookings]);

  const selectedDates = useMemo(() => enumerateDateRange(startDate, endDate), [startDate, endDate]);
  const hasDateConflict = selectedDates.some((d) => lockedDatesSet.has(d));

  const breakdown = useMemo(() => {
    return calculateRentalBreakdown({
      dailyPriceMad: item?.daily_price_mad || 0,
      daysCount: Math.max(1, selectedDates.length),
      lastMinuteDiscountPct: item?.last_minute_discount_pct || 0,
      deliveryRequested,
      deliveryFeeMad: item?.delivery_fee_mad ?? DEFAULT_DELIVERY_FEE_MAD,
      depositMad: item?.deposit_mad || 0,
      membershipTier: profile?.membership_tier || 'none',
    });
  }, [item, selectedDates.length, deliveryRequested, profile?.membership_tier]);

  const groupMembersList = useMemo(() => {
    if (!isGroupRental) return [];
    const extras = groupEmailsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const totalPeople = 1 + extras.length;
    const perPersonMad = Math.round((breakdown.totalPaidMad / totalPeople) * 100) / 100;
    return [
      { label: profile?.full_name || tr('You (Lead)', 'Vous (Chef)', 'أنت (المنظم)'), share_mad: perPersonMad, paid: true },
      ...extras.map((email) => ({ label: email, share_mad: perPersonMad, paid: false })),
    ];
  }, [isGroupRental, groupEmailsText, breakdown.totalPaidMad, profile?.full_name, tr]);

  const handleConfirmBooking = async () => {
    if (!user) {
      navigate('/auth', { state: { from: `/items/${id}` } });
      return;
    }
    if (!item || !supabase) return;
    if (user.id === item.owner_id) {
      addToast({
        title: tr('You own this item', 'Vous êtes le propriétaire', 'أنت تملك هذا الإعلان'),
        description: tr('Switch to another listing to book.', 'Choisissez une autre annonce pour réserver.', 'اختر منتجاً آخر للحجز.'),
        type: 'error',
      });
      return;
    }
    if (hasDateConflict || selectedDates.length === 0) {
      addToast({
        title: tr('Dates unavailable', 'Dates indisponibles', 'التواريخ غير متاحة'),
        description: tr(
          'Selected dates overlap with a booked or blocked date.',
          'Les dates choisies chevauchent une période réservée ou bloquée.',
          'التواريخ المختارة تتعارض مع فترة محجوزة أو محظورة.'
        ),
        type: 'error',
      });
      return;
    }
    const walletSolde = Number(profile?.wallet_balance_mad || 0);
    if (walletSolde < breakdown.totalPaidMad) {
      addToast({
        title: tr('Insufficient Wallet Solde', 'Solde du portefeuille insuffisant', 'رصيد المحفظة غير كافٍ'),
        description: tr(
          `Need ${(breakdown.totalPaidMad - walletSolde).toFixed(2)} MAD more. Use Quick Recharge below.`,
          `Il manque ${(breakdown.totalPaidMad - walletSolde).toFixed(2)} MAD. Utilisez la recharge rapide ci-dessous.`,
          `تحتاج إلى ${(breakdown.totalPaidMad - walletSolde).toFixed(2)} درهم إضافية. استخدم الشحن السريع أدناه.`
        ),
        type: 'error',
      });
      return;
    }

    setSubmitting(true);
    const bookingCode = generateBookingCode();
    const handoverOtp = generateOtp4();
    const returnOtp = generateOtp4();

    const { data: rpcRes, error: rpcErr } = await supabase.rpc('create_booking_with_wallet', {
      p_item_id: item.id,
      p_start_date: startDate,
      p_end_date: endDate,
      p_days_count: breakdown.daysCount,
      p_base_amount_mad: breakdown.baseAmountMad,
      p_discount_mad: breakdown.discountMad,
      p_delivery_requested: deliveryRequested,
      p_delivery_fee_mad: breakdown.deliveryFeeMad,
      p_platform_commission_mad: breakdown.platformCommissionMad,
      p_deposit_mad: breakdown.depositMad,
      p_total_paid_mad: breakdown.totalPaidMad,
      p_points_earned: breakdown.pointsEarned,
      p_booking_code: bookingCode,
      p_handover_otp: handoverOtp,
      p_return_otp: returnOtp,
      p_is_group_rental: isGroupRental,
      p_group_members: groupMembersList,
    });

    const createdId = rpcRes?.booking_id;

    if (rpcErr || !rpcRes?.ok || !createdId) {
      setSubmitting(false);
      addToast({
        title: tr('Booking failed', 'Échec de la réservation', 'فشل الحجز'),
        description:
          rpcErr?.message ||
          rpcRes?.error ||
          tr('Could not complete booking.', 'Impossible de finaliser la réservation.', 'تعذر إتمام الحجز.'),
        type: 'error',
      });
      return;
    }

    const serverHandoverOtp = rpcRes.handover_otp || handoverOtp;

    await refreshProfile();
    setSubmitting(false);
    addToast({
      title: tr(`Booking ${bookingCode} Confirmed!`, `Réservation ${bookingCode} confirmée !`, `تم تأكيد الحجز ${bookingCode}!`),
      description: tr(
        `Handover OTP: ${serverHandoverOtp} • Escrow secured.`,
        `Code OTP de remise : ${serverHandoverOtp} • Séquestre sécurisé.`,
        `رمز التسليم OTP: ${serverHandoverOtp} • تم تأمين مبلغ الضمان.`
      ),
      type: 'success',
    });
    navigate(`/dashboard?tab=active-loops&booking=${createdId}`);
  };

  const handleResellBuy = async () => {
    if (!user) {
      navigate('/auth', { state: { from: `/items/${id}` } });
      return;
    }
    if (!item || !supabase || submitting) return;
    if (user.id === item.owner_id) {
      addToast({
        title: tr('You own this item', 'Vous êtes le propriétaire', 'أنت تملك هذا المنتج'),
        description: tr('You cannot buy your own listing.', 'Vous ne pouvez pas acheter votre propre annonce.', 'لا يمكنك شراء إعلانك الخاص.'),
        type: 'error',
      });
      return;
    }
    const resellAmount = Number(item.resell_price_mad || item.retail_value_mad || 0);
    const walletSolde = Number(profile?.wallet_balance_mad || 0);
    if (walletSolde < resellAmount) {
      addToast({
        title: tr('Insufficient Wallet Solde', 'Solde insuffisant', 'رصيد المحفظة غير كافٍ'),
        description: tr(
          `Need ${(resellAmount - walletSolde).toFixed(2)} MAD more. Recharge your wallet first.`,
          `Il manque ${(resellAmount - walletSolde).toFixed(2)} MAD. Rechargez votre portefeuille d’abord.`,
          `تحتاج إلى ${(resellAmount - walletSolde).toFixed(2)} درهم إضافية. اشحن محفظتك أولاً.`
        ),
        type: 'error',
      });
      return;
    }

    setSubmitting(true);
    const { data, error } = await supabase.rpc('complete_resell_purchase', {
      p_item_id: item.id,
    });
    setSubmitting(false);

    if (error || !data?.ok) {
      addToast({
        title: tr('Resell purchase could not complete', 'Échec de l’achat définitif', 'تعذر إتمام الشراء الدائم'),
        description:
          error?.code === 'PGRST202'
            ? 'Run supabase/full_setup_and_rls.sql in Supabase SQL Editor first.'
            : error?.message || data?.error || tr('Could not process Resell buyout.', 'Impossible de traiter l’achat.', 'تعذرت معالجة طلب الشراء.'),
        type: 'error',
      });
      return;
    }

    await refreshProfile();
    addToast({
      title: tr('Purchased via LOOPA Resell!', 'Acheté via LOOPA Resell !', 'تم الشراء عبر LOOPA Resell!'),
      description: tr(
        `${item.title} is now yours (+${data.points_earned || 0} LOOPA Points).`,
        `${item.title} est désormais à vous (+${data.points_earned || 0} Points LOOPA).`,
        `أصبح ${item.title} ملكك الآن (+${data.points_earned || 0} نقطة LOOPA).`
      ),
      type: 'success',
    });
    navigate('/dashboard?tab=wallet');
  };

  const handleSubmitItemReview = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/auth', { state: { from: `/items/${id}` } });
      return;
    }
    if (!supabase || !item || submittingReview) return;
    if (user.id === item.owner_id) {
      addToast({ title: tr('Owners cannot review their own items', 'Vous ne pouvez pas évaluer votre propre annonce', 'لا يمكنك تقييم إعلانك الخاص'), type: 'error' });
      return;
    }
    setSubmittingReview(true);
    const matchingBooking = itemBookings.find((b) => b.renter_id === user.id);
    const { data: inserted, error } = await supabase
      .from('reviews')
      .insert({
        booking_id: matchingBooking?.id || null,
        item_id: item.id,
        reviewer_id: user.id,
        reviewee_id: item.owner_id,
        review_type: 'item',
        rating: newReviewRating,
        comment: newReviewComment.trim(),
      })
      .select('*')
      .single();
    setSubmittingReview(false);
    if (error) {
      addToast({ title: tr('Could not post review', 'Impossible de publier l’avis', 'تعذر نشر التقييم'), description: error.message, type: 'error' });
      return;
    }
    setItemReviews((prev) => [{ ...inserted, reviewer: profile }, ...prev]);
    setNewReviewComment('');
    addToast({ title: tr('Review published!', 'Avis publié !', 'تم نشر تقييمك بنجاح!'), type: 'success' });
  };

  const handleReportItem = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/auth', { state: { from: `/items/${id}` } });
      return;
    }
    if (!supabase || !item || reporting) return;
    setReporting(true);

    const { data: rpcData, error: rpcErr } = await supabase.rpc('submit_report', {
      p_target_type: 'item',
      p_target_item_id: item.id,
      p_target_user_id: item.owner_id,
      p_reason: reportCategory,
      p_description: reportReason.trim(),
    });

    if (rpcErr || !rpcData?.ok) {
      const combinedReason = reportReason.trim() ? `${reportCategory}: ${reportReason.trim()}` : reportCategory;
      await supabase.rpc('report_item_to_admin', {
        p_item_id: item.id,
        p_reason: combinedReason,
      });
    }

    setReporting(false);
    setShowReportForm(false);
    setReportReason('');
    addToast({
      title: tr('Reported to LOOPA Admin!', 'Signalé à l’Administration LOOPA !', 'تم إرسال البلاغ إلى إدارة LOOPA!'),
      description: tr('Moderation will review this listing shortly.', 'La modération va examiner cette annonce.', 'سيقوم فريق الإشراف بمراجعة هذا الإعلان قريباً.'),
      type: 'info',
    });
  };

  if (loading) {
    return <PageLoader label={tr('Loading item & live Smart Calendar...', 'Chargement de l’article & du calendrier...', 'جاري تحميل المنتج والتقويم الذكي...')} />;
  }

  if (!item || (item.status !== 'available' && user?.id !== item.owner_id && !isAdmin)) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-2">
        <p className="font-display font-bold text-2xl">
          {!item
            ? tr('Item not found', 'Article introuvable', 'المنتج غير موجود')
            : tr('Listing is pending Admin review', 'Annonce en attente de validation Admin', 'الإعلان قيد مراجعة الإدارة')}
        </p>
        {item && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr(
              'This item is hidden from the public Marketplace until an Admin approves it.',
              'Cet article est masqué jusqu’à ce qu’un administrateur le valide.',
              'هذا الإعلان مخفي عن السوق العام حتى توافق عليه الإدارة.'
            )}
          </p>
        )}
        <Link to="/marketplace" className="mt-4 inline-block text-sm text-[#E84393] underline">
          {tr('Back to Marketplace', 'Retour au Marché', 'العودة إلى السوق')}
        </Link>
      </div>
    );
  }

  const photos =
    Array.isArray(item.photos) && item.photos.length > 0
      ? item.photos
      : ['https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1000&q=80'];

  // Next 14 days quick visual availability strip
  const upcoming14Days = Array.from({ length: 14 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() + idx);
    return d.toISOString().slice(0, 10);
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/marketplace" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#E84393]">
          <ArrowLeft className="w-4 h-4 rtl-flip" /> {tr('Back to Marketplace', 'Retour au Marché', 'العودة إلى السوق')}
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleFavorite(item.id)}
            className={`inline-flex items-center gap-1.5 rounded-full glass-pill px-3.5 py-2 text-xs font-bold transition-colors ${
              isFavorite(item.id) ? 'text-[#E84393] border-[#E84393]/40' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isFavorite(item.id) ? 'fill-[#E84393]' : ''}`} />
            {isFavorite(item.id) ? tr('Saved', 'Enregistré', 'محفوظ') : tr('Save Item', 'Sauvegarder', 'حفظ')}
          </button>
          {(user?.id === item.owner_id || isAdmin) && (
            <Link
              to={`/edit-item/${item.id}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-loop-gradient px-4 py-2 text-xs font-bold text-white shadow-glow"
            >
              {requiresModerationReview(item.status)
                ? tr('Edit & Resubmit Listing', 'Modifier et Soumettre', 'تعديل وإعادة إرسال الإعلان')
                : tr('Edit Listing', 'Modifier l’annonce', 'تعديل الإعلان')}
            </Link>
          )}
        </div>
      </div>

      {(user?.id === item.owner_id || isAdmin) && item.status !== 'available' && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-700 dark:text-amber-200">
          <div>
            <p className="font-bold flex flex-wrap items-center gap-2">
              <span>{tr('Hidden from Marketplace — Status:', 'Masqué du Marché — Statut :', 'مخفي عن السوق — الحالة:')}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getItemStatusMeta(item.status, tr).badgeClass}`}>
                {getItemStatusMeta(item.status, tr).label}
              </span>
            </p>
            <p className="mt-0.5 opacity-90">
              {item.admin_review_note ||
                tr(
                  'This listing stays hidden until an Admin approves it. If edits were requested, update and resubmit below.',
                  'Cette annonce reste masquée jusqu’à validation par l’Admin. Mettez à jour si des modifications sont demandées.',
                  'يبقى هذا الإعلان مخفياً حتى توافق الإدارة. إذا طُلبت تعديلات، قم بالتحديث وإعادة الإرسال.'
                )}
            </p>
          </div>
          <Link
            to={`/edit-item/${item.id}`}
            className="rounded-full bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600"
          >
            {tr('Edit Listing', 'Modifier l’annonce', 'تعديل الإعلان')} {isRtl ? '←' : '→'}
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left: Gallery + Quality Breakdown + Owner Rental History */}
        <div className="lg:col-span-7 space-y-5">
          <SpotlightCard className="p-3">
            <div className="rounded-2xl overflow-hidden bg-[#F6F4EE] aspect-[16/10]">
              <img src={photos[activePhoto]} alt={item.title} className="w-full h-full object-cover" />
            </div>
            {photos.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto">
                {photos.map((src, idx) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setActivePhoto(idx)}
                    className={`w-20 h-14 rounded-xl overflow-hidden border-2 shrink-0 ${
                      activePhoto === idx ? 'border-[#E84393]' : 'border-transparent opacity-70'
                    }`}
                  >
                    <img src={src} alt={`${item.title} ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </SpotlightCard>

          <SpotlightCard innerClassName="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-[#E84393]/10 text-[#E84393] px-3 py-1 text-xs font-semibold">
                {categoryLabel} • {conditionLabel}
              </span>
              <span className="font-mono text-xs font-bold text-emerald-400">
                {tr('LOOPA Quality Score:', 'Score Qualité LOOPA :', 'تقييم الجودة LOOPA:')} {item.quality_score}/100
              </span>
            </div>

            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 dark:text-white">
              {item.title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {item.description ||
                tr(
                  'Verified local gear ready for smart rental in Morocco.',
                  'Équipement local vérifié prêt pour la location intelligente au Maroc.',
                  'معدات محلية موثوقة وجاهزة للكراء الذكي في المغرب.'
                )}
            </p>

            {/* Quality Score Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-200 dark:border-white/10 text-center">
              <div className="rounded-2xl bg-slate-100 dark:bg-white/5 p-3">
                <p className="text-[11px] text-slate-400">{tr('Condition', 'État', 'الحالة')}</p>
                <p className="font-mono font-bold text-sm mt-0.5">{conditionLabel}</p>
              </div>
              <div className="rounded-2xl bg-slate-100 dark:bg-white/5 p-3">
                <p className="text-[11px] text-slate-400">{tr('Retail Value', 'Valeur neuve', 'القيمة الأصلية')}</p>
                <p className="font-mono font-bold text-sm mt-0.5">
                  {Number(item.retail_value_mad || 0).toLocaleString()} {currencyUnit}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-100 dark:bg-white/5 p-3">
                <p className="text-[11px] text-slate-400">{tr('Location', 'Localisation', 'الموقع')}</p>
                <p className="font-semibold text-sm mt-0.5">{item.city} • {item.neighborhood}</p>
              </div>
            </div>
          </SpotlightCard>

          {/* Owner Profile & Rental History */}
          <SpotlightCard innerClassName="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link to={`/owners/${item.owner_id}`} className="flex items-center gap-3 group">
                {item.owner?.avatar_url ? (
                  <img
                    src={item.owner.avatar_url}
                    alt={item.owner?.full_name || tr('Owner', 'Propriétaire', 'المالك')}
                    className="w-12 h-12 rounded-2xl object-cover shrink-0 border border-white/15"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-loop-gradient text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                    {(item.owner?.full_name || 'O')[0].toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display font-bold text-base text-slate-900 dark:text-white group-hover:text-[#E84393] transition-colors">
                      {item.owner?.business_name || item.owner?.full_name || tr('LOOPA Owner', 'Propriétaire LOOPA', 'مالك LOOPA')}
                    </h3>
                    {item.owner?.verified_owner && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                        <ShieldCheck className="w-3.5 h-3.5" /> {tr('Verified Owner', 'Propriétaire Vérifié', 'مالك موثق')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {item.owner?.city || item.city} • {item.owner?.total_rentals || 0}{' '}
                    {tr('completed rentals', 'locations terminées', 'كراءات مكتملة')}
                  </p>
                </div>
              </Link>
              <div className="flex items-center gap-4">
                <div className="text-end">
                  <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-400">
                    <Star className="w-4 h-4 fill-amber-400" /> {item.owner?.rating_avg || '5.0'}
                  </span>
                  <p className="text-[11px] text-slate-400">
                    {ownerReviews.length} {tr('reviews', 'avis', 'تقييمات')}
                  </p>
                </div>
                <Link
                  to={`/owners/${item.owner_id}`}
                  className="rounded-full glass-pill px-3.5 py-1.5 text-xs font-bold text-[#E84393] hover:bg-[#E84393]/10 whitespace-nowrap"
                >
                  {tr('View Profile & History', 'Voir Profil & Historique', 'عرض الملف والسجل')} {isRtl ? '←' : '→'}
                </Link>
              </div>
            </div>

            {ownerReviews.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-white/10">
                <p className="text-xs font-mono uppercase text-slate-400">
                  {tr('Recent Rental History', 'Historique Récent', 'أحدث تقييمات المالك')}
                </p>
                {ownerReviews.map((rev) => (
                  <div key={rev.id} className="text-xs rounded-xl bg-slate-100 dark:bg-white/5 p-3">
                    <div className="flex justify-between font-semibold">
                      <span>{rev.reviewer?.full_name || tr('Renter', 'Locataire', 'مكتري')}</span>
                      <span className="text-amber-400">{rev.rating} ★</span>
                    </div>
                    <p className="text-slate-500 dark:text-slate-300 mt-1">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}

            {user?.id !== item.owner_id && (
              <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowReportForm((s) => !s)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-400 hover:underline"
                >
                  <Flag className="w-3.5 h-3.5" /> {tr('Report Item to Admin', 'Signaler cet article à l’Admin', 'إبلاغ الإدارة عن هذا الإعلان')}
                </button>
                {showReportForm && (
                  <form onSubmit={handleReportItem} className="space-y-2 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { key: 'Fake or misleading photos', label: tr('Fake or misleading photos', 'Photos fausses ou trompeuses', 'صور مزيفة أو مضللة') },
                        { key: 'Prohibited or unsafe item', label: tr('Prohibited or unsafe item', 'Article interdit ou dangereux', 'منتج محظور أو غير آمن') },
                        { key: 'Unrealistic price / scam', label: tr('Unrealistic price / scam', 'Prix irréaliste / arnaque', 'سعر غير منطقي / احتيال') },
                        { key: 'Spam / duplicate listing', label: tr('Spam / duplicate', 'Spam / doublon', 'محتوى مكرر / مزعج') },
                      ].map((preset) => (
                        <button
                          key={preset.key}
                          type="button"
                          onClick={() => setReportCategory(preset.key)}
                          className={`rounded-full px-2.5 py-1 text-[11px] transition-colors ${
                            reportCategory === preset.key
                              ? 'bg-rose-500 text-white font-bold'
                              : 'bg-slate-100 dark:bg-white/10 hover:bg-rose-500/15'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      placeholder={tr('Optional extra details for Admin moderation...', 'Détails supplémentaires (optionnel)...', 'تفاصيل إضافية للإدارة (اختياري)...')}
                      className="w-full rounded-xl bg-slate-100 dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={reporting}
                      className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white hover:bg-rose-600 disabled:opacity-50"
                    >
                      {reporting ? tr('Sending Report...', 'Envoi...', 'جاري الإرسال...') : tr('Submit Report to Admin', 'Envoyer le Signalement', 'إرسال البلاغ للإدارة')}
                    </button>
                  </form>
                )}
              </div>
            )}
          </SpotlightCard>

          {/* Item Reviews & Comments */}
          <SpotlightCard innerClassName="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                {tr('Item Reviews & Comments', 'Avis & Commentaires sur l’Article', 'تقييمات وتعليقات المنتج')} ({itemReviews.length})
              </h3>
              {itemReviews.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-mono font-bold text-amber-400">
                  <Star className="w-3.5 h-3.5 fill-amber-400" />
                  {(itemReviews.reduce((s, r) => s + Number(r.rating || 0), 0) / itemReviews.length).toFixed(1)} / 5
                </span>
              )}
            </div>

            {user?.id !== item.owner_id && (
              <form onSubmit={handleSubmitItemReview} className="rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {tr('Leave a Rating & Review', 'Laisser une Note & un Avis', 'أضف تقييمك وتعليقك')}
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setNewReviewRating(s)}
                        aria-label={`${s} stars`}
                      >
                        <Star className={`w-4 h-4 ${s <= newReviewRating ? 'fill-amber-400 text-amber-400' : 'text-slate-400'}`} />
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={2}
                  required
                  value={newReviewComment}
                  onChange={(e) => setNewReviewComment(e.target.value)}
                  placeholder={tr('Share your experience with this gear or ask a question...', 'Partagez votre expérience avec cet équipement...', 'شارك تجربتك مع هذا المنتج أو اترك تعليقاً...')}
                  className="w-full rounded-xl bg-white dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="rounded-xl bg-loop-gradient px-4 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50"
                >
                  {submittingReview ? tr('Publishing...', 'Publication...', 'جاري النشر...') : tr(`Post ${newReviewRating}★ Review`, `Publier Avis ${newReviewRating}★`, `نشر التقييم ${newReviewRating}★`)}
                </button>
              </form>
            )}

            {itemReviews.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
                {tr('No item reviews yet. Be the first to review!', 'Aucun avis pour le moment.', 'لا توجد تقييمات بعد. كن أول من يقيّم!')}
              </p>
            ) : (
              <div className="space-y-2.5">
                {itemReviews.map((rev) => (
                  <div key={rev.id} className="rounded-2xl bg-slate-100/80 dark:bg-white/5 p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {rev.reviewer?.full_name || tr('LOOPA Member', 'Membre LOOPA', 'عضو LOOPA')}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-amber-400 font-mono font-bold">
                        {rev.rating} <Star className="w-3 h-3 fill-amber-400" />
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </SpotlightCard>
        </div>

        {/* Right: Smart Calendar, Price Breakdown, Group Split & Resell */}
        <div className="lg:col-span-5 sticky top-24 space-y-4">
          <SpotlightCard innerClassName="p-6 space-y-5">
            {/* Rent vs Resell Tabs */}
            {item.resell_enabled && (
              <div className="grid grid-cols-2 rounded-2xl p-1 bg-slate-100 dark:bg-white/5">
                <button
                  type="button"
                  onClick={() => setModeTab('rent')}
                  className={`py-2 rounded-xl text-xs font-bold transition-colors ${
                    modeTab === 'rent' ? 'bg-loop-gradient text-white' : 'text-slate-500'
                  }`}
                >
                  {tr('Smart Rental', 'Location Intelligente', 'كراء ذكي')}
                </button>
                <button
                  type="button"
                  onClick={() => setModeTab('resell')}
                  className={`py-2 rounded-xl text-xs font-bold transition-colors ${
                    modeTab === 'resell' ? 'bg-amber-500 text-white' : 'text-slate-500'
                  }`}
                >
                  {tr('LOOPA Resell (Buy)', 'LOOPA Resell (Achat)', 'شراء دائم (Resell)')}
                </button>
              </div>
            )}

            {modeTab === 'rent' ? (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                      {item.daily_price_mad} {currencyUnit}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {tr('/ day', '/ jour', '/ يوم')}
                    </span>
                  </div>
                  {item.last_minute_discount_pct > 0 && (
                    <span className="rounded-full bg-[#E84393]/15 px-3 py-1 text-xs font-mono font-bold text-[#E84393]">
                      <span dir="ltr">-{item.last_minute_discount_pct}%</span>{' '}
                      {tr('Deal', 'Promo', 'عرض')}
                    </span>
                  )}
                </div>

                {/* Real-time Smart Calendar Strip */}
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs mb-2">
                    <span className="font-semibold flex items-center gap-1.5">
                      <CalendarIcon className="w-3.5 h-3.5 text-[#F97316]" />{' '}
                      {tr('LOOPA Smart Calendar (Live Sync)', 'Calendrier Intelligent (Sync Direct)', 'تقويم LOOPA الذكي (تحديث مباشر)')}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {tr('Red = Booked/Blocked', 'Rouge = Réservé/Bloqué', 'الأحمر = محجوز / غير متاح')}
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5 mb-3">
                    {upcoming14Days.map((d) => {
                      const locked = lockedDatesSet.has(d);
                      const inRange = d >= startDate && d <= endDate;
                      return (
                        <button
                          key={d}
                          type="button"
                          disabled={locked}
                          onClick={() => {
                            if (d < startDate) setStartDate(d);
                            else setEndDate(d);
                          }}
                          className={`rounded-lg py-1.5 text-[11px] font-mono border transition-colors ${
                            locked
                              ? 'bg-rose-500/20 border-rose-500/30 text-rose-400 line-through cursor-not-allowed'
                              : inRange
                                ? 'bg-loop-gradient text-white border-transparent font-bold'
                                : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 hover:border-[#E84393]'
                          }`}
                        >
                          {d.slice(8)}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">
                        {tr('Start Date', 'Date de début', 'تاريخ البداية')}
                      </label>
                      <ModernDatePicker
                        min={today}
                        value={startDate}
                        allowClear={false}
                        ariaLabel={tr('Start Date', 'Date de début', 'تاريخ البداية')}
                        onChange={(e) => {
                          setStartDate(e.target.value);
                          if (e.target.value > endDate) setEndDate(e.target.value);
                        }}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">
                        {tr('End Date', 'Date de fin', 'تاريخ النهاية')}
                      </label>
                      <ModernDatePicker
                        min={startDate}
                        value={endDate}
                        allowClear={false}
                        ariaLabel={tr('End Date', 'Date de fin', 'تاريخ النهاية')}
                        onChange={(e) => setEndDate(e.target.value)}
                      />
                    </div>
                  </div>
                  {hasDateConflict && (
                    <p className="mt-2 text-xs text-rose-400 font-semibold">
                      {tr(
                        'Selected range includes booked/blocked dates. Pick available dates.',
                        'La période inclut des dates déjà réservées ou bloquées.',
                        'الفترة المختارة تتضمن أياماً محجوزة أو غير متاحة. اختر تواريخ أخرى.'
                      )}
                    </p>
                  )}
                </div>

                {/* Delivery & Group Split Toggles */}
                <div className="space-y-2.5">
                  {item.delivery_available && (
                    <label className="flex items-center justify-between rounded-2xl p-3 bg-slate-100/80 dark:bg-white/5 cursor-pointer text-xs">
                      <span className="flex items-center gap-2 font-semibold">
                        <Truck className="w-4 h-4 text-[#F97316]" />{' '}
                        {tr('LOOPA Door-to-Door Delivery', 'Livraison Porte-à-Porte LOOPA', 'توصيل LOOPA من الباب إلى الباب')}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-slate-400">
                          {profile?.membership_tier && profile.membership_tier !== 'none'
                            ? tr('FREE', 'GRATUIT', 'مجاني')
                            : (
                              <>
                                <span dir="ltr">+{item.delivery_fee_mad}</span> {currencyUnit}
                              </>
                            )}
                        </span>
                        <input
                          type="checkbox"
                          checked={deliveryRequested}
                          onChange={(e) => setDeliveryRequested(e.target.checked)}
                          className="accent-[#E84393]"
                        />
                      </div>
                    </label>
                  )}

                  <label className="flex items-center justify-between rounded-2xl p-3 bg-slate-100/80 dark:bg-white/5 cursor-pointer text-xs">
                    <span className="flex items-center gap-2 font-semibold">
                      <Users className="w-4 h-4 text-sky-400" />{' '}
                      {tr('LOOPA Group Rental (Split Cost)', 'Location de Groupe (Partager le coût)', 'كراء جماعي (تقسيم التكلفة)')}
                    </span>
                    <input
                      type="checkbox"
                      checked={isGroupRental}
                      onChange={(e) => setIsGroupRental(e.target.checked)}
                      className="accent-[#E84393]"
                    />
                  </label>

                  {isGroupRental && (
                    <div className="rounded-2xl border border-sky-500/30 bg-sky-500/5 p-3 space-y-2">
                      <label className="block text-[11px] font-semibold text-sky-400">
                        {tr(
                          'Add friends/teammates (comma-separated emails)',
                          'Ajouter des amis/coéquipiers (e-mails séparés par virgule)',
                          'أضف الأصدقاء أو أعضاء الفريق (بريد إلكتروني مفصول بفاصلة)'
                        )}
                      </label>
                      <input
                        type="text"
                        value={groupEmailsText}
                        onChange={(e) => setGroupEmailsText(e.target.value)}
                        placeholder="amina@ensa.ma, karim@casa.ma"
                        dir="ltr"
                        className="w-full rounded-xl bg-white dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-3 py-2 text-xs"
                      />
                      <div className="space-y-1">
                        {groupMembersList.map((m) => (
                          <div key={m.label} className="flex justify-between text-[11px]">
                            <span className="truncate">{m.label}</span>
                            <span className="font-mono font-bold">
                              {m.share_mad} {currencyUnit} ({m.paid ? tr('Paid', 'Payé', 'مدفوع') : tr('Invited', 'Invité', 'مدعو')})
                            </span>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(window.location.href);
                          addToast({
                            title: tr('Group split invite link copied!', 'Lien d’invitation copié !', 'تم نسخ رابط الدعوة المشترك!'),
                            type: 'success',
                          });
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:underline"
                      >
                        <Copy className="w-3 h-3" /> {tr('Copy shareable invite link', 'Copier le lien d’invitation', 'نسخ رابط الدعوة للمشاركة')}
                      </button>
                    </div>
                  )}
                </div>

                {/* Transparent Price Breakdown */}
                <div className="rounded-2xl bg-slate-100 dark:bg-[#090B10] border border-slate-200 dark:border-white/10 p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span>
                      {tr(
                        `Rental (${breakdown.daysCount} day${breakdown.daysCount > 1 ? 's' : ''})`,
                        `Location (${breakdown.daysCount} jour${breakdown.daysCount > 1 ? 's' : ''})`,
                        `مدة الكراء (${breakdown.daysCount} ${breakdown.daysCount === 1 ? 'يوم' : 'أيام'})`
                      )}
                    </span>
                    <span className="font-mono">{breakdown.baseAmountMad} {currencyUnit}</span>
                  </div>
                  {breakdown.discountMad > 0 && (
                    <div className="flex justify-between text-[#E84393]">
                      <span>{tr('Last-Minute Discount', 'Réduction Dernière Minute', 'خصم اللحظة الأخيرة')}</span>
                      <span className="font-mono">
                        <span dir="ltr">-{breakdown.discountMad}</span> {currencyUnit}
                      </span>
                    </div>
                  )}
                  {breakdown.deliveryFeeMad > 0 && (
                    <div className="flex justify-between">
                      <span>{tr('LOOPA Delivery', 'Livraison LOOPA', 'توصيل LOOPA')}</span>
                      <span className="font-mono">{breakdown.deliveryFeeMad} {currencyUnit}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-400">
                    <span>{tr('Included 15% Platform Commission', 'Commission plateforme 15% incluse', 'عمولة المنصة 15% مشمولة')}</span>
                    <span className="font-mono">{breakdown.platformCommissionMad} {currencyUnit}</span>
                  </div>
                  <div className="flex justify-between text-emerald-400">
                    <span>{tr('Refundable Escrow Deposit', 'Caution séquestre remboursable', 'مبلغ الضمان المسترد')}</span>
                    <span className="font-mono">{breakdown.depositMad} {currencyUnit}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex justify-between font-bold text-sm">
                    <span>{tr('Total Due (incl. Escrow)', 'Total à payer (caution incl.)', 'المجموع المستحق (شامل الضمان)')}</span>
                    <span className="font-mono">{breakdown.totalPaidMad} {currencyUnit}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-amber-400 font-mono">
                    <span className="flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> {tr('LOOPA Points Earned', 'Points LOOPA gagnés', 'نقاط LOOPA المكتسبة')}
                    </span>
                    <span>
                      <span dir="ltr">+{breakdown.pointsEarned}</span> {tr('PTS', 'PTS', 'نقطة')}
                    </span>
                  </div>
                </div>

                {user && Number(profile?.wallet_balance_mad || 0) < breakdown.totalPaidMad && (
                  <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs space-y-2">
                    <p className="text-rose-400 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>
                        {tr(
                          `Wallet Solde (${Number(profile?.wallet_balance_mad || 0).toFixed(2)} MAD) is below total due (${breakdown.totalPaidMad} MAD).`,
                          `Votre solde (${Number(profile?.wallet_balance_mad || 0).toFixed(2)} MAD) est inférieur au total (${breakdown.totalPaidMad} MAD).`,
                          `رصيد محفظتك (${Number(profile?.wallet_balance_mad || 0).toFixed(2)} درهم) أقل من المجموع المطلوب (${breakdown.totalPaidMad} درهم).`
                        )}
                      </span>
                    </p>
                    <button
                      type="button"
                      disabled={recharging}
                      onClick={async () => {
                        setRecharging(true);
                        const needed = Math.max(
                          20,
                          Math.ceil(breakdown.totalPaidMad - Number(profile?.wallet_balance_mad || 0))
                        );
                        const res = await topUpWallet({
                          userId: user.id,
                          currentBalance: profile?.wallet_balance_mad || 0,
                          amountMad: needed,
                          methodLabel: 'Quick Booking Top-Up',
                        });
                        setRecharging(false);
                        if (res.ok) {
                          await refreshProfile();
                          addToast({
                            title: tr(`Recharged +${res.added} MAD`, `Rechargé +${res.added} MAD`, `تم شحن +${res.added} درهم`),
                            type: 'success',
                          });
                        } else {
                          addToast({
                            title: tr('Recharge failed', 'Échec de la recharge', 'فشل الشحن'),
                            description: res.error,
                            type: 'error',
                          });
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-600"
                    >
                      <Plus className="w-3 h-3" />{' '}
                      {recharging
                        ? tr('Adding...', 'Ajout...', 'جاري الشحن...')
                        : tr(
                            `Quick Recharge +${Math.max(20, Math.ceil(breakdown.totalPaidMad - Number(profile?.wallet_balance_mad || 0)))} MAD`,
                            `Recharge Rapide +${Math.max(20, Math.ceil(breakdown.totalPaidMad - Number(profile?.wallet_balance_mad || 0)))} MAD`,
                            `شحن سريع +${Math.max(20, Math.ceil(breakdown.totalPaidMad - Number(profile?.wallet_balance_mad || 0)))} درهم`
                          )}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={submitting || hasDateConflict}
                  onClick={handleConfirmBooking}
                  className="w-full rounded-xl bg-loop-gradient py-3.5 text-sm font-bold text-white shadow-glow hover:opacity-95 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting
                    ? tr('Securing Escrow...', 'Sécurisation Séquestre...', 'جاري تأمين الضمان...')
                    : item.instant_booking
                      ? tr('Instant Book & Lock Escrow', 'Réserver & Bloquer Séquestre', 'حجز فوري وتأمين الضمان')
                      : tr('Request Booking', 'Demander la Réservation', 'طلب الحجز')}
                </button>
              </>
            ) : (
              /* LOOPA Resell Tab */
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-amber-400 text-xs font-mono uppercase">
                  <ShoppingBag className="w-4 h-4" />{' '}
                  {tr('LOOPA Resell Permanent Buyout', 'Achat Définitif LOOPA Resell', 'شراء دائم عبر LOOPA Resell')}
                </div>
                <p className="font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {Number(item.resell_price_mad || 0).toLocaleString()} {currencyUnit}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tr(
                    'Own this verified item permanently instead of renting. Protected by LOOPA inspection and escrow.',
                    'Achetez cet article vérifié définitivement au lieu de le louer. Protégé par l’inspection et le séquestre LOOPA.',
                    'امتلك هذا المنتج الموثق بشكل دائم بدلاً من كرائه، مع حماية الفحص والضمان من LOOPA.'
                  )}
                </p>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleResellBuy}
                  className="w-full rounded-xl bg-amber-500 py-3.5 text-sm font-bold text-white hover:bg-amber-600 transition-colors"
                >
                  {submitting
                    ? tr('Processing...', 'Traitement...', 'جاري التنفيذ...')
                    : tr('Buy Permanently via LOOPA Resell', 'Acheter Définitivement via LOOPA Resell', 'شراء دائم عبر LOOPA Resell')}
                </button>
              </div>
            )}
          </SpotlightCard>
        </div>
      </div>
    </div>
  );
}

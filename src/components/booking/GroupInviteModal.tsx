import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Star,
  UserPlus,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';

interface GroupParticipantView {
  id: string;
  display_name: string;
  invited_email?: string | null;
  is_organizer: boolean;
  share_amount: number;
  rental_share: number;
  escrow_share: number;
  status: 'pending' | 'accepted' | 'declined' | 'paid' | 'refunded' | 'expired';
  decline_reason?: string;
}

interface GroupInviteDetails {
  participant: {
    id: string;
    status: string;
    is_organizer: boolean;
    share_amount: number;
    rental_share: number;
    escrow_share: number;
  };
  group_rental: {
    id: string;
    status: string;
    total_amount: number;
    escrow_amount: number;
    expires_at: string;
    is_organizer: boolean;
    organizer_name: string;
  };
  booking: {
    id: string;
    booking_code: string;
    start_date: string;
    end_date: string;
    days_count: number;
    delivery_requested: boolean;
    delivery_fee_mad: number;
    delivery_distance_km?: number | null;
    status: string;
  };
  item: {
    id: string;
    title: string;
    photo: string;
    city: string;
    neighborhood: string;
    owner_name: string;
    owner_rating: number;
    owner_verified: boolean;
  };
  participants: GroupParticipantView[];
}

export interface GroupInviteModalProps {
  open: boolean;
  onClose?: () => void;
  inviteToken?: string | null;
  groupRentalId?: string | null;
  asPage?: boolean;
  onUpdated?: () => void;
}

function formatRemaining(expiresAt: string, nowMs: number): string {
  const target = new Date(expiresAt).getTime();
  if (Number.isNaN(target)) return '--';
  const diff = target - nowMs;
  if (diff <= 0) return 'Expired';
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export const GroupInviteModal: React.FC<GroupInviteModalProps> = ({
  open,
  onClose,
  inviteToken = null,
  groupRentalId = null,
  asPage = false,
  onUpdated,
}) => {
  const { user, profile, refreshProfile } = useAuth();
  const { tr } = useLanguage();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorCode, setErrorCode] = useState<number>(0);
  const [details, setDetails] = useState<GroupInviteDetails | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyAction, setBusyAction] = useState(false);

  const [showDeclineBox, setShowDeclineBox] = useState(false);
  const [declineReason, setDeclineReason] = useState('');
  const [replaceSlotId, setReplaceSlotId] = useState<string | null>(null);
  const [replaceEmail, setReplaceEmail] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [open]);

  const loadDetails = useCallback(async () => {
    if (!open || !supabase) return;
    setLoading(true);
    setErrorMsg('');
    setErrorCode(0);

    try {
      if (inviteToken) {
        const { data, error } = await supabase.rpc('get_group_invite_by_token', {
          p_token: inviteToken,
        });
        if (error || !data?.ok) {
          setErrorCode(Number(data?.code || 400));
          setErrorMsg(data?.error || error?.message || 'Unable to load invitation.');
          setDetails(null);
        } else {
          setDetails(data as GroupInviteDetails);
        }
        setLoading(false);
        return;
      }

      if (groupRentalId && user?.id) {
        const { data: gRow, error: gErr } = await supabase
          .from('group_rentals')
          .select('*, booking:bookings(*, item:items(id, title, photos, city, neighborhood, owner_id))')
          .eq('id', groupRentalId)
          .maybeSingle();

        if (gErr || !gRow) {
          setErrorCode(403);
          setErrorMsg('Group Rental not found or access denied.');
          setDetails(null);
          setLoading(false);
          return;
        }

        const { data: parts } = await supabase
          .from('group_rental_participants')
          .select('*')
          .eq('group_rental_id', groupRentalId)
          .order('is_organizer', { ascending: false })
          .order('created_at', { ascending: true });

        const booking = gRow.booking;
        const item = booking?.item;
        const myPart = (parts || []).find((p: any) => p.user_id === user.id) || parts?.[0];

        setDetails({
          participant: {
            id: myPart?.id || '',
            status: myPart?.status || 'paid',
            is_organizer: Boolean(myPart?.is_organizer || gRow.organizer_id === user.id),
            share_amount: Number(myPart?.share_amount || 0),
            rental_share: Number(myPart?.rental_share || 0),
            escrow_share: Number(myPart?.escrow_share || 0),
          },
          group_rental: {
            id: gRow.id,
            status: gRow.status,
            total_amount: Number(gRow.total_amount),
            escrow_amount: Number(gRow.escrow_amount),
            expires_at: gRow.expires_at,
            is_organizer: gRow.organizer_id === user.id,
            organizer_name: profile?.full_name || 'Organizer',
          },
          booking: {
            id: booking.id,
            booking_code: booking.booking_code,
            start_date: booking.start_date,
            end_date: booking.end_date,
            days_count: booking.days_count,
            delivery_requested: booking.delivery_requested,
            delivery_fee_mad: Number(booking.delivery_fee_mad || 0),
            delivery_distance_km: booking.delivery_distance_km,
            status: booking.status,
          },
          item: {
            id: item?.id || '',
            title: item?.title || 'LOOPA Rental',
            photo: item?.photos?.[0] || '',
            city: item?.city || 'Casablanca',
            neighborhood: item?.neighborhood || '',
            owner_name: 'LOOPA Owner',
            owner_rating: 5.0,
            owner_verified: true,
          },
          participants: (parts || []).map((p: any) => ({
            id: p.id,
            display_name: p.is_organizer ? 'Organizer' : p.invited_email,
            invited_email: p.invited_email,
            is_organizer: p.is_organizer,
            share_amount: Number(p.share_amount),
            rental_share: Number(p.rental_share),
            escrow_share: Number(p.escrow_share),
            status: p.status,
            decline_reason: p.decline_reason,
          })),
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unexpected error loading Group Rental.');
    } finally {
      setLoading(false);
    }
  }, [open, inviteToken, groupRentalId, user?.id, profile?.full_name]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  // Realtime participant status sync while modal/page is open
  useEffect(() => {
    const gid = details?.group_rental?.id;
    if (!open || !supabase || !gid) return undefined;
    const ch = supabase
      .channel(`group-modal-${gid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_rental_participants', filter: `group_rental_id=eq.${gid}` },
        () => loadDetails()
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'group_rentals', filter: `id=eq.${gid}` },
        () => loadDetails()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [open, details?.group_rental?.id, loadDetails]);

  if (!open) return null;

  const handleRespond = async (action: 'accept_pay' | 'decline') => {
    if (!supabase || !inviteToken) return;
    setBusyAction(true);
    const { data, error } = await supabase.rpc('respond_to_group_invite', {
      p_token: inviteToken,
      p_action: action,
      p_decline_reason: action === 'decline' ? declineReason.trim() : '',
    });
    setBusyAction(false);

    if (error || !data?.ok) {
      addToast({
        title: tr('Action failed', 'Échec', 'تعذر التنفيذ'),
        description: data?.error || error?.message,
        type: 'error',
      });
      return;
    }

    await refreshProfile();
    await loadDetails();
    onUpdated?.();
    if (action === 'accept_pay') {
      addToast({
        title: data.group_confirmed
          ? tr('Group Rental Funded & Confirmed!', 'Location de groupe confirmée !', 'تم تمويل وتأكيد الحجز الجماعي!')
          : tr('Your share is paid & held in escrow!', 'Votre part est payée !', 'تم دفع حصتك بنجاح!'),
        type: 'success',
      });
    } else {
      addToast({
        title: tr('Invitation declined', 'Invitation refusée', 'تم رفض الدعوة'),
        description: tr('The organizer has been notified.', 'L’organisateur a été informé.', 'تم إشعار المنظم.'),
        type: 'info',
      });
    }
  };

  const handleReplaceParticipant = async (participantId: string) => {
    if (!supabase || !details?.group_rental?.id || !replaceEmail.trim()) return;
    setBusyAction(true);
    const { data, error } = await supabase.rpc('replace_group_participant', {
      p_group_rental_id: details.group_rental.id,
      p_participant_id: participantId,
      p_new_email: replaceEmail.trim(),
    });

    if (!error && data?.ok && data?.token) {
      await supabase.functions.invoke('send-group-invite-email', {
        body: {
          booking_code: details.booking.booking_code,
          item_title: details.item.title,
          start_date: details.booking.start_date,
          end_date: details.booking.end_date,
          organizer_name: details.group_rental.organizer_name,
          app_origin: window.location.origin,
          invites: [{ email: data.email, token: data.token, share_amount: data.share_amount }],
        },
      }).catch(() => {});
    }
    setBusyAction(false);

    if (error || !data?.ok) {
      addToast({
        title: tr('Replacement failed', 'Échec du remplacement', 'تعذر الاستبدال'),
        description: data?.error || error?.message,
        type: 'error',
      });
      return;
    }

    setReplaceSlotId(null);
    setReplaceEmail('');
    await loadDetails();
    onUpdated?.();
    addToast({ title: tr('Invitations have been sent.', 'Invitation envoyée.', 'تم إرسال الدعوة.'), type: 'success' });
  };

  const handleAbsorbShare = async (participantId: string) => {
    if (!supabase || !details?.group_rental?.id) return;
    setBusyAction(true);
    const { data, error } = await supabase.rpc('absorb_declined_share', {
      p_group_rental_id: details.group_rental.id,
      p_participant_id: participantId,
    });
    setBusyAction(false);

    if (error || !data?.ok) {
      addToast({
        title: tr('Could not absorb share', 'Impossible de couvrir la part', 'تعذر تغطية الحصة'),
        description: data?.error || error?.message,
        type: 'error',
      });
      return;
    }
    await refreshProfile();
    await loadDetails();
    onUpdated?.();
    addToast({
      title: data.group_confirmed
        ? tr('Group Rental Confirmed!', 'Location confirmée !', 'تم تأكيد الحجز!')
        : tr('Share covered successfully', 'Part couverte avec succès', 'تمت تغطية الحصة بنجاح'),
      type: 'success',
    });
  };

  const handleCancelGroup = async () => {
    if (!supabase || !details?.group_rental?.id) return;
    setBusyAction(true);
    const { data, error } = await supabase.rpc('cancel_group_rental', {
      p_group_rental_id: details.group_rental.id,
    });
    setBusyAction(false);

    if (error || !data?.ok) {
      addToast({
        title: tr('Cancel failed', 'Échec annulation', 'فشل الإلغاء'),
        description: data?.error || error?.message,
        type: 'error',
      });
      return;
    }
    await refreshProfile();
    await loadDetails();
    onUpdated?.();
    addToast({
      title: tr('Group Rental cancelled & paid shares refunded', 'Location annulée et parts remboursées', 'تم إلغاء الحجز واسترجاع الحصص المدفوعة'),
      type: 'info',
    });
  };

  const statusBadge = (st: string) => {
    switch (st) {
      case 'paid':
        return 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400';
      case 'declined':
        return 'bg-rose-500/15 border-rose-500/30 text-rose-400';
      case 'refunded':
      case 'expired':
        return 'bg-slate-500/15 border-slate-500/30 text-slate-400';
      default:
        return 'bg-amber-500/15 border-amber-500/30 text-amber-400';
    }
  };

  const body = (
    <div
      className={`relative w-full ${
        asPage ? 'max-w-3xl mx-auto' : 'max-w-2xl max-h-[90vh] overflow-y-auto'
      } rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11141D] p-6 shadow-2xl space-y-5`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
            <Users className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-display font-extrabold text-lg text-slate-900 dark:text-white">
              {tr('LOOPA Group Rental', 'Location de Groupe LOOPA', 'الكراء الجماعي LOOPA')}
            </h2>
            {details && (
              <p className="text-[11px] font-mono text-slate-400">
                {details.booking.booking_code} • {details.group_rental.status.replace('_', ' ').toUpperCase()}
              </p>
            )}
          </div>
        </div>
        {onClose && !asPage && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full glass-pill flex items-center justify-center text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {loading ? (
        <div className="py-14 flex flex-col items-center justify-center gap-3 text-xs text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-[#E84393]" />
          <span>{tr('Verifying invitation & split details...', 'Vérification de l’invitation...', 'جاري التحقق من الدعوة...')}</span>
        </div>
      ) : errorMsg ? (
        <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-5 space-y-3 text-center">
          <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto" />
          <p className="font-display font-bold text-base text-rose-400">
            {errorCode === 403 ? '403 Forbidden' : tr('Invitation Unavailable', 'Invitation Indisponible', 'الدعوة غير متاحة')}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">{errorMsg}</p>
          {!user && (
            <button
              type="button"
              onClick={() => navigate('/auth', { state: { from: window.location.pathname } })}
              className="rounded-full bg-loop-gradient px-5 py-2 text-xs font-bold text-white"
            >
              {tr('Sign In with Invited Email', 'Connexion avec l’e-mail invité', 'تسجيل الدخول بالبريد المدعو')}
            </button>
          )}
        </div>
      ) : details ? (
        <>
          {/* Item & Dates Summary */}
          <div className="rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 flex flex-col sm:flex-row gap-4">
            {details.item.photo && (
              <img
                src={details.item.photo}
                alt={details.item.title}
                className="w-24 h-20 rounded-xl object-cover shrink-0 bg-[#F6F4EE]"
              />
            )}
            <div className="flex-1 min-w-0 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link to={`/items/${details.item.id}`} className="font-display font-bold text-base text-slate-900 dark:text-white hover:text-[#E84393] truncate">
                  {details.item.title}
                </Link>
                <span className="inline-flex items-center gap-1 text-amber-400 font-mono font-bold">
                  <Star className="w-3.5 h-3.5 fill-amber-400" /> {Number(details.item.owner_rating).toFixed(1)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#F97316]" />
                  {details.item.city}{details.item.neighborhood ? ` • ${details.item.neighborhood}` : ''}
                </span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <Calendar className="w-3.5 h-3.5 text-sky-400" />
                  {details.booking.start_date} → {details.booking.end_date} ({details.booking.days_count}d)
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-400">
                  {tr('Organized by', 'Organisé par', 'منظم من طرف')}: <strong className="text-slate-200">{details.group_rental.organizer_name}</strong>
                  {details.item.owner_verified && (
                    <span className="ms-2 inline-flex items-center gap-0.5 text-emerald-400">
                      <ShieldCheck className="w-3 h-3" /> Verified Owner
                    </span>
                  )}
                </span>
                {details.group_rental.status !== 'confirmed' && details.group_rental.status !== 'cancelled' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[10px] font-mono font-bold text-amber-400">
                    <Clock className="w-3 h-3" /> {formatRemaining(details.group_rental.expires_at, nowMs)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Your Share Breakdown */}
          <div className="rounded-2xl border border-[#E84393]/30 bg-gradient-to-br from-[#E84393]/10 to-[#F97316]/5 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 text-xs">
              <p className="font-mono uppercase text-[10px] tracking-wider text-[#E84393] font-bold">
                {tr('Your Exact Group Share', 'Votre Part Exacte', 'حصتك المحددة')}
              </p>
              <p className="font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                {Number(details.participant.share_amount).toFixed(2)} MAD
              </p>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-300">
                {tr('Rental', 'Location', 'الكراء')}: {Number(details.participant.rental_share).toFixed(2)} MAD +{' '}
                {tr('Refundable Escrow', 'Caution remboursable', 'الضمان المسترد')}: {Number(details.participant.escrow_share).toFixed(2)} MAD
              </p>
            </div>
            <div className="text-end space-y-1 text-xs">
              <span className={`inline-flex rounded-full border px-3 py-1 text-[11px] font-mono font-bold uppercase ${statusBadge(details.participant.status)}`}>
                {details.participant.status}
              </span>
              {user && (
                <p className="text-[11px] font-mono text-slate-400 flex items-center justify-end gap-1">
                  <Wallet className="w-3 h-3 text-emerald-400" />
                  {tr('Wallet', 'Solde', 'الرصيد')}: {Number(profile?.wallet_balance_mad || 0).toFixed(2)} MAD
                </p>
              )}
            </div>
          </div>

          {/* Participants List + Organizer Recovery Controls */}
          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
              {tr('Group Participants', 'Participants du Groupe', 'أعضاء المجموعة')} ({details.participants.length})
            </p>
            <div className="space-y-2">
              {details.participants.map((p) => {
                const canRecoverSlot =
                  details.group_rental.is_organizer &&
                  !p.is_organizer &&
                  ['declined', 'pending'].includes(p.status) &&
                  !['confirmed', 'cancelled', 'expired'].includes(details.group_rental.status);

                return (
                  <div
                    key={p.id}
                    className="rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">{p.display_name}</p>
                        {p.decline_reason && (
                          <p className="text-[11px] text-rose-400 italic mt-0.5">“{p.decline_reason}”</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {Number(p.share_amount).toFixed(2)} MAD
                        </span>
                        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase ${statusBadge(p.status)}`}>
                          {p.status}
                        </span>
                      </div>
                    </div>

                    {canRecoverSlot && (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => setReplaceSlotId(replaceSlotId === p.id ? null : p.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-sky-500/15 border border-sky-500/30 px-3 py-1.5 text-[11px] font-bold text-sky-400 hover:bg-sky-500/25"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            {tr('Invite Replacement', 'Remplacer', 'دعوة بديل')}
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleAbsorbShare(p.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 text-[11px] font-bold text-emerald-400 hover:bg-emerald-500/25"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            {tr(`Absorb & Pay (${p.share_amount} MAD)`, `Couvrir (${p.share_amount} MAD)`, `تغطية الحصة (${p.share_amount} درهم)`)}
                          </button>
                        </div>

                        {replaceSlotId === p.id && (
                          <div className="flex gap-2">
                            <input
                              type="email"
                              value={replaceEmail}
                              onChange={(e) => setReplaceEmail(e.target.value)}
                              placeholder="replacement@loopa.ma"
                              dir="ltr"
                              className="flex-1 rounded-xl bg-white dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              disabled={busyAction || !replaceEmail.trim()}
                              onClick={() => handleReplaceParticipant(p.id)}
                              className="rounded-xl bg-loop-gradient px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                            >
                              {tr('Send', 'Envoyer', 'إرسال')}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Invited Teammate Actions: Accept & Pay vs Decline */}
          {!details.participant.is_organizer &&
            ['pending', 'accepted'].includes(details.participant.status) &&
            !['cancelled', 'expired', 'confirmed'].includes(details.group_rental.status) &&
            inviteToken && (
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/10">
                {showDeclineBox && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={declineReason}
                      onChange={(e) => setDeclineReason(e.target.value)}
                      placeholder={tr('Optional reason for declining...', 'Raison optionnelle...', 'سبب اختياري للرفض...')}
                      className="loopa-input text-xs"
                    />
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleRespond('accept_pay')}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-loop-gradient py-3 px-4 text-xs font-bold text-white shadow-glow hover:opacity-95 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {busyAction
                      ? tr('Processing...', 'Traitement...', 'جاري الدفع...')
                      : tr(`Accept & Pay My Share (${details.participant.share_amount} MAD)`, `Accepter & Payer (${details.participant.share_amount} MAD)`, `قبول ودفع حصتي (${details.participant.share_amount} درهم)`)}
                  </button>

                  {showDeclineBox ? (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleRespond('decline')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500 px-4 py-3 text-xs font-bold text-white hover:bg-rose-600 disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" /> {tr('Confirm Decline', 'Confirmer le Refus', 'تأكيد الرفض')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => setShowDeclineBox(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs font-bold text-rose-400 hover:bg-rose-500/20"
                    >
                      <XCircle className="w-4 h-4" /> {tr('Decline Invite', 'Refuser', 'رفض الدعوة')}
                    </button>
                  )}
                </div>
              </div>
            )}

          {/* Organizer Global Cancel Action */}
          {details.group_rental.is_organizer &&
            !['confirmed', 'cancelled', 'expired'].includes(details.group_rental.status) && (
              <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-slate-400">
                  {tr(
                    'Cancelling immediately frees the calendar and auto-refunds all paid members.',
                    'L’annulation libère le calendrier et rembourse les membres ayant payé.',
                    'الإلغاء يحرر التقويم ويعيد الأموال تلقائياً لجميع المشاركين.'
                  )}
                </p>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleCancelGroup}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-400 hover:bg-rose-500/20"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  {tr('Cancel Group Rental', 'Annuler Location de Groupe', 'إلغاء الحجز الجماعي')}
                </button>
              </div>
            )}
        </>
      ) : null}
    </div>
  );

  if (asPage) return body;

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      {body}
    </div>,
    document.body
  );
};

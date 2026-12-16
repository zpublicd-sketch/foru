import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Ban,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  MessageSquareWarning,
  Package,
  Phone,
  Scale,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../hooks/useNotifications';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { BeforeAfterSlider } from '../components/ui/BeforeAfterSlider';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { SlideOverDrawer } from '../components/ui/SlideOverDrawer';
import { KycAuditModal } from '../components/admin/KycAuditModal';
import { MaintenanceControlCard, MaintenanceStatusStrip } from '../components/admin/MaintenanceControlCard';
import { PlatformSettingsCard } from '../components/admin/PlatformSettingsCard';
import { AiConciergeSettingsCard } from '../components/admin/AiConciergeSettingsCard';
import { ModerationIncidentsPanel } from '../components/admin/ModerationIncidentsPanel';
import { DirectChatBox } from '../components/chat/DirectChatBox';
import { UserAvatar } from '../components/ui/UserAvatar';
import { getItemStatusMeta, requiresModerationReview } from '../utils/loopaLogic';
import {
  formatChatPreviewText,
  formatShortRelativeTime,
  isAdminAlertNotification,
} from '../utils/notificationHelpers';

function UserAvatarThumb({ profile }) {
  return (
    <UserAvatar
      src={profile?.avatar_url}
      name={profile?.full_name || profile?.email || 'L'}
      alt={profile?.full_name || 'User'}
      sizeClass="w-9 h-9"
      textClass="font-bold text-xs"
      imgClassName="border border-slate-200 dark:border-white/15"
    />
  );
}

const BOOKING_SAFE_COLUMNS =
  'id, booking_code, item_id, renter_id, owner_id, start_date, end_date, days_count, base_amount_mad, discount_mad, delivery_requested, delivery_fee_mad, platform_commission_mad, deposit_mad, total_paid_mad, points_earned, status, is_group_rental, group_members, proof_receipt, created_at, updated_at';

export function AdminDashboardPage() {
  const { user: currentAdmin } = useAuth();
  const { lang, tr } = useLanguage();
  const { maintenanceMode } = useSiteSettings();
  const { addToast } = useToast();
  const { notifications: adminNotifications, markAllRead: markAdminAlertsRead } = useNotifications(
    currentAdmin?.id,
    'admin'
  );
  const unreadAdminAlerts = adminNotifications.filter(isAdminAlertNotification).length;

  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => searchParams.get('tab') || 'overview'); // overview | users | catalog | moderation | chat-moderation | chat | audit | settings
  const [pendingAppealsCount, setPendingAppealsCount] = useState(0);
  const [profiles, setProfiles] = useState([]);
  const [items, setItems] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [reports, setReports] = useState([]);
  const [legacyReports, setLegacyReports] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [selectedDisputeLogs, setSelectedDisputeLogs] = useState([]);
  const [activeDisputeId, setActiveDisputeId] = useState(null);

  // Filters & search
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState('all'); // all | active | suspended | pending_kyc | approved
  const [itemSearch, setItemSearch] = useState('');
  const [itemFilter, setItemFilter] = useState('all'); // all | reported | pending
  const [bookingSearch, setBookingSearch] = useState('');
  const [reportFilter, setReportFilter] = useState('open'); // open | closed | all

  // Drawers / Modals
  const [inspectItem, setInspectItem] = useState(null);
  const [editNote, setEditNote] = useState('');
  const [pauseOnEditReq, setPauseOnEditReq] = useState(true);
  const [sendingEditReq, setSendingEditReq] = useState(false);
  const [auditUser, setAuditUser] = useState(null);
  const [kycBusy, setKycBusy] = useState(false);

  // User moderation actions
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState(null);
  const [deletingUserId, setDeletingUserId] = useState(null);
  const [actionUserTarget, setActionUserTarget] = useState(null); // { profile, mode: 'suspend' | 'edit_profile' }
  const [actionNote, setActionNote] = useState('');
  const [busyUserAction, setBusyUserAction] = useState(false);
  const [resetPasswordTarget, setResetPasswordTarget] = useState(null);
  const [sendingResetUserId, setSendingResetUserId] = useState(null);

  // Admin Stealth Chat state
  const [chatTargetUser, setChatTargetUser] = useState(null);
  const [activeConvId, setActiveConvId] = useState(null);
  const [openingChat, setOpeningChat] = useState(false);
  const [chatUserSearch, setChatUserSearch] = useState('');
  const [adminInboxMap, setAdminInboxMap] = useState({});
  const activeChatRef = useRef({ activeTab: 'overview', activeConvId: null, chatTargetUserId: null });
  const adminIdsRef = useRef(new Set());
  const handledDeepLinkRef = useRef('');

  const markAdminChatRead = useCallback(async (convId, targetUserId) => {
    if (!supabase || (!convId && !targetUserId)) return;

    setAdminInboxMap((prev) => {
      const key = targetUserId || Object.keys(prev).find((k) => prev[k]?.conversationId === convId);
      if (!key || !prev[key] || prev[key].unreadCount === 0) return prev;
      return {
        ...prev,
        [key]: { ...prev[key], unreadCount: 0 },
      };
    });

    window.dispatchEvent(
      new CustomEvent('loopa:notifications-sync', {
        detail: { conversationId: convId || null, senderId: targetUserId || null },
      })
    );

    await supabase.rpc('admin_mark_conversation_read', {
      p_conversation_id: convId || null,
      p_user_id: targetUserId || null,
    });
  }, []);

  useEffect(() => {
    activeChatRef.current = {
      activeTab,
      activeConvId,
      chatTargetUserId: chatTargetUser?.id || null,
    };
  }, [activeTab, activeConvId, chatTargetUser?.id]);

  useEffect(() => {
    const ids = new Set(profiles.filter((p) => p.role === 'admin').map((p) => p.id));
    if (currentAdmin?.id) ids.add(currentAdmin.id);
    adminIdsRef.current = ids;
  }, [profiles, currentAdmin?.id]);

  const loadAdminChatInbox = useCallback(async () => {
    if (!supabase || !currentAdmin?.id) return;
    const { data, error } = await supabase.rpc('get_admin_chat_inbox');
    if (!error && Array.isArray(data)) {
      const nextMap = {};
      for (const row of data) {
        if (!row?.user_id) continue;
        nextMap[row.user_id] = {
          conversationId: row.conversation_id,
          userId: row.user_id,
          lastMessageContent: row.last_message_content || '',
          lastMessageSenderId: row.last_message_sender_id || null,
          lastMessageAt: row.last_message_at || null,
          unreadCount: Number(row.unread_count || 0),
        };
      }
      setAdminInboxMap(nextMap);
    }
  }, [currentAdmin?.id]);

  const logAudit = useCallback(
    async (action, targetType, targetId, details = {}) => {
      if (!supabase || !currentAdmin?.id) return;
      await supabase.from('admin_audit_logs').insert({
        admin_id: currentAdmin.id,
        admin_email: currentAdmin.email || '',
        action,
        target_type: targetType,
        target_id: String(targetId || ''),
        details,
      });
    },
    [currentAdmin?.id, currentAdmin?.email]
  );

  const loadAll = useCallback(async () => {
    if (!supabase) return;
    const [pRes, iRes, bRes, dRes, repRes, legRes, audRes, appRes, incRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('items').select('*').order('created_at', { ascending: false }),
      supabase.from('bookings').select(BOOKING_SAFE_COLUMNS).order('created_at', { ascending: false }),
      supabase.from('disputes').select(`*, booking:bookings(${BOOKING_SAFE_COLUMNS})`).order('created_at', { ascending: false }),
      supabase.from('reports').select('*').order('created_at', { ascending: false }),
      supabase
        .from('support_tickets')
        .select('*')
        .eq('category', 'Item Report')
        .eq('status', 'open')
        .order('created_at', { ascending: false }),
      supabase.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(60),
      supabase.from('suspension_appeals').select('id').eq('status', 'pending'),
      supabase.from('moderation_incidents').select('id').eq('reviewed_by_admin', false),
    ]);
    setProfiles(pRes.data || []);
    setItems(iRes.data || []);
    setBookings(bRes.data || []);
    setDisputes(dRes.data || []);
    setReports(repRes.data || []);
    setLegacyReports(legRes.data || []);
    setAuditLogs(audRes.data || []);
    const pendingAppeals = Array.isArray(appRes?.data) ? appRes.data.length : 0;
    const unreviewedIncidents = Array.isArray(incRes?.data) ? incRes.data.length : 0;
    setPendingAppealsCount(pendingAppeals + unreviewedIncidents);
    await loadAdminChatInbox();
  }, [loadAdminChatInbox]);

  useEffect(() => {
    loadAll();
    if (!supabase) return undefined;

    const subId = Math.random().toString(36).slice(2, 8);
    const channel = supabase
      .channel(`admin-live-${subId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'disputes' }, loadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, loadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, loadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, loadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, loadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_audit_logs' }, loadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_tickets' }, loadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'suspension_appeals' }, loadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'moderation_incidents' }, loadAll)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversations' }, () => {
        loadAdminChatInbox();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversations' }, () => {
        loadAdminChatInbox();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async (payload) => {
        const incoming = payload.new;
        if (!incoming || incoming.is_blocked) return;

        const senderIsAdmin = adminIdsRef.current.has(incoming.sender_id);
        const receiverIsAdmin = adminIdsRef.current.has(incoming.receiver_id);

        if (!senderIsAdmin && !receiverIsAdmin && !incoming.is_admin_message) {
          return;
        }

        const otherUserId = senderIsAdmin ? incoming.receiver_id : incoming.sender_id;
        if (!otherUserId || adminIdsRef.current.has(otherUserId)) return;

        const isFromUser = !senderIsAdmin;
        const isPageFocused =
          typeof document !== 'undefined' &&
          document.visibilityState === 'visible' &&
          document.hasFocus();
        const isCurrentlyOpen =
          isPageFocused &&
          activeChatRef.current.activeTab === 'chat' &&
          ((incoming.conversation_id && activeChatRef.current.activeConvId === incoming.conversation_id) ||
            activeChatRef.current.chatTargetUserId === otherUserId);

        setAdminInboxMap((prev) => {
          const existing = prev[otherUserId] || {};
          const nextUnread = isFromUser
            ? isCurrentlyOpen
              ? 0
              : Number(existing.unreadCount || 0) + 1
            : Number(existing.unreadCount || 0);

          return {
            ...prev,
            [otherUserId]: {
              conversationId: incoming.conversation_id || existing.conversationId || null,
              userId: otherUserId,
              lastMessageContent: incoming.content || '',
              lastMessageSenderId: incoming.sender_id,
              lastMessageAt: incoming.created_at || new Date().toISOString(),
              unreadCount: nextUnread,
            },
          };
        });

        if (isFromUser && isCurrentlyOpen) {
          markAdminChatRead(incoming.conversation_id, otherUserId);
        }

        // If sender profile isn't in local profiles state yet, fetch it so the row renders immediately
        setProfiles((prevProfiles) => {
          if (prevProfiles.some((p) => p.id === otherUserId)) return prevProfiles;
          supabase
            .from('profiles')
            .select('*')
            .eq('id', otherUserId)
            .maybeSingle()
            .then(({ data: newProf }) => {
              if (newProf?.id) {
                setProfiles((curr) => (curr.some((p) => p.id === newProf.id) ? curr : [newProf, ...curr]));
              }
            });
          return prevProfiles;
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, (payload) => {
        if (payload.new?.admin_is_read) {
          loadAdminChatInbox();
        }
      })
      .subscribe();

    const onFocusOrVisible = () => {
      if (document.visibilityState !== 'hidden') loadAll();
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    const pollInterval = setInterval(() => {
      if (document.visibilityState !== 'hidden') loadAll();
    }, 10000);

    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      clearInterval(pollInterval);
    };
  }, [loadAll, loadAdminChatInbox, markAdminChatRead]);

  const openStealthChatWithUser = useCallback(
    async (targetProfile, knownConvId = null) => {
      if (!supabase || !targetProfile?.id || openingChat) return;

      let convId = knownConvId || adminInboxMap[targetProfile.id]?.conversationId || null;
      if (!convId) {
        setOpeningChat(true);
        const { data: createdConvId, error } = await supabase.rpc('get_or_create_conversation', {
          p_other_user_id: targetProfile.id,
          p_booking_id: null,
          p_is_admin_thread: true,
        });
        setOpeningChat(false);
        if (error || !createdConvId) {
          addToast({
            title: tr('Could not open chat', 'Impossible d’ouvrir la discussion', 'تعذر فتح المحادثة'),
            description: error?.message || '',
            type: 'error',
          });
          return;
        }
        convId = createdConvId;
        await logAudit('admin_chat_start', 'conversation', convId, { user_email: targetProfile.email });
      }

      setChatTargetUser(targetProfile);
      setActiveConvId(convId);
      setActiveTab('chat');
      await markAdminChatRead(convId, targetProfile.id);
    },
    [openingChat, adminInboxMap, addToast, tr, logAudit, markAdminChatRead]
  );

  const handleSelectTab = useCallback(
    (nextTab) => {
      if (nextTab !== 'chat') {
        setChatTargetUser(null);
        setActiveConvId(null);
        activeChatRef.current = {
          activeTab: nextTab,
          activeConvId: null,
          chatTargetUserId: null,
        };
      }
      setActiveTab(nextTab);
      setSearchParams(nextTab === 'overview' ? {} : { tab: nextTab }, { replace: true });
    },
    [setSearchParams]
  );

  // Sync activeTab ONLY when the URL query string itself changes (never on background data refreshes)
  const searchParamsKey = searchParams.toString();
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [searchParamsKey, searchParams]);

  // Deep-link support from Admin Notification Bell / Toast clicks (?tab=chat&user=...&conv=...)
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const userParam = searchParams.get('user');
    const convParam = searchParams.get('conv');
    if (tabParam !== 'chat' || (!userParam && !convParam)) return;

    const linkKey = `${tabParam}:${userParam || ''}:${convParam || ''}`;
    if (handledDeepLinkRef.current === linkKey) return;

    const resolvedUserId =
      userParam ||
      Object.values(adminInboxMap).find((e) => e.conversationId === convParam)?.userId ||
      '';
    if (!resolvedUserId) return;

    const matchedProfile = profiles.find((p) => p.id === resolvedUserId);
    if (matchedProfile) {
      handledDeepLinkRef.current = linkKey;
      openStealthChatWithUser(matchedProfile, convParam || null);
      setSearchParams({ tab: 'chat' }, { replace: true });
    } else if (supabase) {
      supabase
        .from('profiles')
        .select('*')
        .eq('id', resolvedUserId)
        .maybeSingle()
        .then(({ data: fetchedProf }) => {
          if (fetchedProf?.id) {
            handledDeepLinkRef.current = linkKey;
            setProfiles((prev) => (prev.some((p) => p.id === fetchedProf.id) ? prev : [fetchedProf, ...prev]));
            openStealthChatWithUser(fetchedProf, convParam || null);
            setSearchParams({ tab: 'chat' }, { replace: true });
          }
        });
    }
  }, [searchParamsKey, searchParams, profiles, adminInboxMap, openStealthChatWithUser, setSearchParams]);

  useEffect(() => {
    const onOpenAdminChat = (e) => {
      const { userId, conversationId } = e.detail || {};
      if (!userId && !conversationId) return;
      setActiveTab('chat');
      const resolvedUserId =
        userId || Object.values(adminInboxMap).find((item) => item.conversationId === conversationId)?.userId;
      const targetProf = resolvedUserId ? profiles.find((p) => p.id === resolvedUserId) : null;
      if (targetProf) {
        openStealthChatWithUser(targetProf, conversationId || null);
      } else if (resolvedUserId) {
        setSearchParams({
          tab: 'chat',
          user: resolvedUserId,
          ...(conversationId ? { conv: conversationId } : {}),
        });
      }
    };
    window.addEventListener('loopa:open-admin-chat', onOpenAdminChat);
    return () => window.removeEventListener('loopa:open-admin-chat', onOpenAdminChat);
  }, [profiles, adminInboxMap, openStealthChatWithUser, setSearchParams]);

  const handleKycDecision = async (targetProfile, approve, rejectionReason = '') => {
    if (!supabase || kycBusy) return;
    setKycBusy(true);
    const nextStatus = approve ? 'approved' : 'rejected';
    const { error } = await supabase
      .from('profiles')
      .update({
        kyc_status: nextStatus,
        verified_owner: approve,
        kyc_rejection_reason: approve ? '' : rejectionReason || '',
      })
      .eq('id', targetProfile.id);

    if (error) {
      setKycBusy(false);
      addToast({ title: 'Action failed', description: error.message, type: 'error' });
      return;
    }

    await supabase.from('notifications').insert({
      user_id: targetProfile.id,
      title: approve ? 'CIN Verified — Badge Granted!' : 'CIN Verification Rejected',
      body: approve
        ? 'Congratulations! You are now a LOOPA Verified Owner.'
        : rejectionReason
          ? `Reason: ${rejectionReason}`
          : 'Please re-upload clearer CIN & selfie photos.',
      type: 'kyc',
      link: '/verify',
    });

    await logAudit(approve ? 'kyc_approve' : 'kyc_reject', 'profile', targetProfile.id, {
      email: targetProfile.email,
      reason: rejectionReason || undefined,
    });

    setAuditUser((prev) =>
      prev && prev.id === targetProfile.id
        ? { ...prev, kyc_status: nextStatus, verified_owner: approve, kyc_rejection_reason: approve ? '' : rejectionReason }
        : prev
    );
    await loadAll();
    setKycBusy(false);
    addToast({
      title: approve
        ? tr(`Verified ${targetProfile.full_name || targetProfile.email}`, `Vérifié : ${targetProfile.full_name || targetProfile.email}`, `تم توثيق ${targetProfile.full_name || targetProfile.email}`)
        : tr(`Rejected/Revoked ${targetProfile.full_name || targetProfile.email}`, `Refusé : ${targetProfile.full_name || targetProfile.email}`, `تم رفض توثيق ${targetProfile.full_name || targetProfile.email}`),
      type: approve ? 'success' : 'info',
    });
  };

  const handleRoleChange = async (targetProfile, nextRole) => {
    if (!supabase) return;
    if (targetProfile.id === currentAdmin?.id) {
      addToast({
        title: tr(
          'Cannot change your own admin role',
          'Impossible de modifier votre propre rôle admin',
          'لا يمكنك تغيير صلاحية حساب الإدارة الخاص بك'
        ),
        type: 'error',
      });
      return;
    }
    const { error } = await supabase.from('profiles').update({ role: nextRole }).eq('id', targetProfile.id);
    if (error) {
      addToast({ title: 'Could not update role', description: error.message, type: 'error' });
      return;
    }
    await logAudit('user_role_change', 'profile', targetProfile.id, { email: targetProfile.email, role: nextRole });
    await loadAll();
    addToast({ title: `${targetProfile.email} -> ${nextRole}`, type: 'success' });
  };

  const resolveUserProfileReports = useCallback(
    async ({ userId, reportId = null, resolutionNote = '', notifyBody = '' }) => {
      if (!supabase || !userId) return;
      let query = supabase
        .from('reports')
        .update({
          status: 'resolved',
          resolved_by: currentAdmin?.id || null,
          resolution_note: resolutionNote,
        })
        .in('status', ['open', 'reviewing']);

      if (reportId) {
        query = query.or(`id.eq.${reportId},and(target_user_id.eq.${userId},target_type.eq.profile)`);
      } else {
        query = query.eq('target_user_id', userId).eq('target_type', 'profile');
      }

      const matchingOpen = reports.filter(
        (r) =>
          ['open', 'reviewing'].includes(r.status) &&
          (r.id === reportId || (r.target_user_id === userId && r.target_type === 'profile'))
      );

      await query;

      const reporterIds = [...new Set(matchingOpen.map((r) => r.reporter_id).filter(Boolean))];
      if (reporterIds.length > 0 && notifyBody) {
        await supabase.from('notifications').insert(
          reporterIds.map((uid) => ({
            user_id: uid,
            title: 'Report Reviewed by Admin',
            body: notifyBody,
            message: notifyBody,
            type: 'moderation',
            link: '/dashboard?tab=notifications',
            action_url: '/dashboard?tab=notifications',
          }))
        );
      }
    },
    [currentAdmin?.id, reports]
  );

  const handleToggleSuspend = async (targetProfile, suspend, reason = '', reportId = null) => {
    if (!supabase || busyUserAction) return;
    if (targetProfile.id === currentAdmin?.id) {
      addToast({ title: tr('Cannot suspend your own admin account', 'Impossible de vous suspendre'), type: 'error' });
      return;
    }
    setBusyUserAction(true);
    const { error } = await supabase
      .from('profiles')
      .update({
        account_status: suspend ? 'suspended' : 'active',
        suspension_reason: suspend ? reason.trim() : '',
      })
      .eq('id', targetProfile.id);
    setBusyUserAction(false);
    if (error) {
      addToast({ title: 'Update failed', description: error.message, type: 'error' });
      return;
    }
    await logAudit(suspend ? 'user_suspend' : 'user_unsuspend', 'profile', targetProfile.id, {
      email: targetProfile.email,
      reason: reason.trim() || undefined,
    });
    if (suspend) {
      await resolveUserProfileReports({
        userId: targetProfile.id,
        reportId,
        resolutionNote: `User suspended: ${reason.trim() || 'Admin moderation'}`,
        notifyBody: `Admin reviewed your report against ${targetProfile.full_name || targetProfile.email} and suspended the account.`,
      });
      const ch = supabase.channel(`force-logout-${targetProfile.id}`);
      ch.subscribe((st) => {
        if (st === 'SUBSCRIBED') {
          ch.send({ type: 'broadcast', event: 'force_logout', payload: { userId: targetProfile.id } }).finally(() =>
            supabase.removeChannel(ch)
          );
        }
      });
    } else {
      await supabase.from('notifications').insert({
        user_id: targetProfile.id,
        title: 'Account Reactivated',
        body: 'Your LOOPA account has been reactivated by Admin.',
        type: 'moderation',
        link: '/dashboard',
      });
    }
    setActionUserTarget(null);
    setActionNote('');
    await loadAll();
    addToast({
      title: suspend
        ? tr(`Suspended ${targetProfile.email}`, `Compte suspendu`, `تم تعليق الحساب`)
        : tr(`Unsuspended ${targetProfile.email}`, `Compte réactivé`, `تم إعادة تفعيل الحساب`),
      type: 'info',
    });
  };

  const handleRequestProfileEdit = async (e) => {
    e.preventDefault();
    if (!supabase || !actionUserTarget?.profile || !actionNote.trim() || busyUserAction) return;
    const target = actionUserTarget.profile;
    const reportId = actionUserTarget.reportId || null;
    setBusyUserAction(true);
    const { error } = await supabase
      .from('profiles')
      .update({ profile_edit_note: actionNote.trim() })
      .eq('id', target.id);
    setBusyUserAction(false);
    if (error) {
      addToast({ title: 'Failed', description: error.message, type: 'error' });
      return;
    }
    await supabase.from('notifications').insert({
      user_id: target.id,
      title: 'Admin Requested a Profile Edit',
      body: actionNote.trim(),
      type: 'edit_request',
      link: '/profile',
    });
    await resolveUserProfileReports({
      userId: target.id,
      reportId,
      resolutionNote: `Profile edit requested: ${actionNote.trim()}`,
      notifyBody: `Admin reviewed your report and requested a profile update from ${target.full_name || target.email}.`,
    });
    await logAudit('user_request_edit', 'profile', target.id, { email: target.email, note: actionNote.trim() });
    setActionUserTarget(null);
    setActionNote('');
    await loadAll();
    addToast({ title: tr('Profile edit request sent!', 'Demande envoyée !', 'تم إرسال طلب تعديل الملف الشخصي!'), type: 'success' });
  };

  const handleDeleteAccount = async (targetProfile) => {
    if (!supabase || !targetProfile?.id || deletingUserId) return;
    if (targetProfile.id === currentAdmin?.id) {
      addToast({ title: 'Cannot delete your own active admin account', type: 'error' });
      return;
    }

    setDeletingUserId(targetProfile.id);
    const { data, error } = await supabase.rpc('admin_delete_account', { p_user_id: targetProfile.id });
    if (error || !data?.ok) {
      const { error: delErr } = await supabase.from('profiles').delete().eq('id', targetProfile.id);
      setDeletingUserId(null);
      setConfirmDeleteUserId(null);
      if (delErr) {
        addToast({ title: 'Could not delete account', description: delErr.message, type: 'error' });
        return;
      }
      await logAudit('user_delete', 'profile', targetProfile.id, { email: targetProfile.email });
    } else {
      setDeletingUserId(null);
      setConfirmDeleteUserId(null);
    }

    const logoutChannel = supabase.channel(`force-logout-${targetProfile.id}`);
    logoutChannel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        logoutChannel
          .send({ type: 'broadcast', event: 'force_logout', payload: { userId: targetProfile.id } })
          .finally(() => supabase.removeChannel(logoutChannel));
      }
    });

    if (auditUser?.id === targetProfile.id) setAuditUser(null);
    await loadAll();
    addToast({
      title: `Account deleted: ${targetProfile.full_name || targetProfile.email}`,
      type: 'info',
    });
  };

  const resolveReportsAndNotify = async ({ itemId, title, body, link }) => {
    if (!supabase || !itemId) return;
    const subjectKey = `REPORT:${itemId}`;
    const { data: reportRows } = await supabase
      .from('support_tickets')
      .select('id, user_id')
      .eq('subject', subjectKey);

    await supabase
      .from('support_tickets')
      .update({ status: 'resolved' })
      .eq('subject', subjectKey)
      .in('status', ['open', 'in_progress']);

    await supabase
      .from('reports')
      .update({ status: 'resolved', resolved_by: currentAdmin?.id, resolution_note: title })
      .eq('target_item_id', itemId)
      .in('status', ['open', 'reviewing']);

    const reporterIds = [...new Set((reportRows || []).map((r) => r.user_id).filter(Boolean))];
    if (reporterIds.length > 0) {
      await supabase.from('notifications').insert(
        reporterIds.map((uid) => ({ user_id: uid, title, body, type: 'moderation', link }))
      );
    }
  };

  const removeListing = async (itemId) => {
    if (!supabase) return;
    const targetItem = items.find((i) => i.id === itemId) || (inspectItem?.id === itemId ? inspectItem : null);
    const itemTitle = targetItem?.title || 'Listing';

    const { error } = await supabase.from('items').delete().eq('id', itemId);
    if (error) {
      addToast({ title: 'Could not delete item', description: error.message, type: 'error' });
      return;
    }

    await resolveReportsAndNotify({
      itemId,
      title: `Reported Item Deleted`,
      body: `"${itemTitle}" that you reported has been deleted by Admin.`,
      link: '/marketplace',
    });

    if (targetItem?.owner_id) {
      await supabase.from('notifications').insert({
        user_id: targetItem.owner_id,
        title: `Listing Deleted by Admin`,
        body: `Your listing "${itemTitle}" was removed by Admin moderation.`,
        type: 'moderation',
        link: '/dashboard',
      });
    }

    await logAudit('item_delete', 'item', itemId, { title: itemTitle, owner_id: targetItem?.owner_id });
    if (inspectItem?.id === itemId) setInspectItem(null);
    await loadAll();
    addToast({ title: tr('Listing deleted', 'Annonce supprimée', 'تم حذف الإعلان'), type: 'info' });
  };

  const handleRequestEdit = async (e) => {
    e.preventDefault();
    if (!supabase || !inspectItem || !editNote.trim() || sendingEditReq) return;
    setSendingEditReq(true);

    if (pauseOnEditReq) {
      let upRes = await supabase
        .from('items')
        .update({ status: 'changes_requested', admin_review_note: editNote.trim() })
        .eq('id', inspectItem.id);
      if (upRes.error) {
        await supabase.from('items').update({ status: 'maintenance' }).eq('id', inspectItem.id);
      }
    }

    await supabase.from('notifications').insert({
      user_id: inspectItem.owner_id,
      title: `Edit Requested on "${inspectItem.title}"`,
      body: `Admin note: ${editNote.trim()}`,
      type: 'edit_request',
      link: `/edit-item/${inspectItem.id}`,
    });

    await resolveReportsAndNotify({
      itemId: inspectItem.id,
      title: `Report Reviewed: Edit Requested`,
      body: `Admin asked the owner to edit "${inspectItem.title}".`,
      link: `/items/${inspectItem.id}`,
    });

    await logAudit('item_request_edit', 'item', inspectItem.id, { title: inspectItem.title, note: editNote.trim() });

    setSendingEditReq(false);
    const savedNote = editNote.trim();
    setEditNote('');
    await loadAll();
    if (pauseOnEditReq) {
      setInspectItem((prev) =>
        prev ? { ...prev, status: 'changes_requested', admin_review_note: savedNote } : prev
      );
    }
    addToast({ title: tr('Edit request sent!', 'Demande de modification envoyée !', 'تم إرسال طلب التعديل!'), type: 'success' });
  };

  const handleSetItemStatus = async (item, nextStatus) => {
    if (!supabase) return;
    let { error } = await supabase
      .from('items')
      .update({ status: nextStatus, ...(nextStatus === 'available' ? { admin_review_note: '' } : {}) })
      .eq('id', item.id);
    if (error && ['rejected', 'under_review', 'reported'].includes(nextStatus)) {
      const fallback = await supabase
        .from('items')
        .update({ status: 'changes_requested' })
        .eq('id', item.id);
      error = fallback.error;
    }
    if (error) {
      addToast({ title: 'Could not update status', description: error.message, type: 'error' });
      return;
    }
    if (nextStatus === 'available') {
      await supabase.from('notifications').insert({
        user_id: item.owner_id,
        title: `Approved & Live: "${item.title}"`,
        body: 'Admin approved your listing. It is now live on Marketplace!',
        type: 'moderation',
        link: `/items/${item.id}`,
      });
      await resolveReportsAndNotify({
        itemId: item.id,
        title: `Listing Approved`,
        body: `"${item.title}" has been verified by Admin.`,
        link: `/items/${item.id}`,
      });
    } else if (nextStatus === 'rejected') {
      await supabase.from('notifications').insert({
        user_id: item.owner_id,
        title: `Listing Rejected: "${item.title}"`,
        body: 'Admin rejected your listing. Edit your listing and resubmit for review.',
        type: 'moderation',
        link: `/edit-item/${item.id}`,
      });
    }
    await logAudit('item_status_change', 'item', item.id, { title: item.title, status: nextStatus });
    setInspectItem((prev) => (prev && prev.id === item.id ? { ...prev, status: nextStatus } : prev));
    await loadAll();
    addToast({
      title: `${tr('Listing status:', 'Statut :', 'حالة الإعلان:')} ${getItemStatusMeta(nextStatus, tr).label}`,
      type: 'success',
    });
  };

  const handleReportResolution = async (report, status, note = '') => {
    if (!supabase) return;
    const { error } = await supabase
      .from('reports')
      .update({ status, resolution_note: note, resolved_by: currentAdmin?.id })
      .eq('id', report.id);
    if (error) {
      addToast({ title: 'Could not update report', description: error.message, type: 'error' });
      return;
    }
    await logAudit(status === 'dismissed' ? 'report_dismiss' : 'report_resolve', 'report', report.id, {
      target_type: report.target_type,
      reason: report.reason,
      note,
    });
    await loadAll();
    addToast({ title: `Report ${status}`, type: 'success' });
  };

  const inspectDispute = async (dispute) => {
    setActiveDisputeId(dispute.id);
    if (!supabase) return;
    const { data } = await supabase
      .from('condition_logs')
      .select('*')
      .eq('booking_id', dispute.booking_id)
      .order('created_at', { ascending: false });
    setSelectedDisputeLogs(data || []);
  };

  const resolveDispute = async (dispute, resolutionStatus) => {
    if (!supabase || !dispute?.id) return;
    const { data, error } = await supabase.rpc('resolve_dispute_with_escrow', {
      p_dispute_id: dispute.id,
      p_resolution: `Resolved by Admin as ${resolutionStatus}`,
      p_outcome: resolutionStatus,
    });
    if (error || !data?.ok) {
      addToast({
        title: tr('Could not settle dispute', 'Échec du règlement', 'تعذر تسوية النزاع'),
        description: error?.message || data?.error || 'Escrow settlement failed.',
        type: 'error',
      });
      return;
    }
    await loadAll();
    addToast({
      title: tr(
        `Dispute resolved (${resolutionStatus})`,
        `Litige résolu (${resolutionStatus})`,
        `تمت تسوية النزاع (${resolutionStatus})`
      ),
      description: tr(
        `Renter refund: ${data.renter_refund_mad ?? 0} MAD • Owner payout: ${data.owner_payout_mad ?? 0} MAD`,
        `Remboursement : ${data.renter_refund_mad ?? 0} MAD • Paiement : ${data.owner_payout_mad ?? 0} MAD`,
        `استرداد للمكتري: ${data.renter_refund_mad ?? 0} درهم • مستحقات المالك: ${data.owner_payout_mad ?? 0} درهم`
      ),
      type: 'success',
    });
  };

  const handleConfirmSendPasswordReset = async () => {
    const target = resetPasswordTarget;
    const targetEmail = target?.email?.trim();
    if (!supabase || !targetEmail || sendingResetUserId) return;

    setSendingResetUserId(target.id);
    const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
      redirectTo: `${window.location.origin}/auth?type=recovery`,
    });
    setSendingResetUserId(null);
    setResetPasswordTarget(null);

    if (error) {
      addToast({
        title: tr('Could not send password reset', 'Échec d’envoi du lien', 'تعذر إرسال رابط إعادة التعيين'),
        description: error.message,
        type: 'error',
      });
      return;
    }

    await logAudit('ADMIN_SEND_PASSWORD_RESET', 'profile', target.id, {
      email: targetEmail,
    });
    await loadAll();
    addToast({
      title: tr('Password reset link sent!', 'Lien de réinitialisation envoyé !', 'تم إرسال رابط إعادة تعيين كلمة المرور!'),
      description: targetEmail,
      type: 'success',
    });
  };

  // KPIs
  const activeUsersCount = profiles.filter((p) => !['suspended', 'banned'].includes(p.account_status)).length;
  const activeItemsCount = items.filter((i) => i.status === 'available').length;
  const activeBookingsCount = bookings.filter((b) =>
    ['pending', 'confirmed', 'handover_verified', 'active', 'return_verified', 'disputed'].includes(b.status)
  ).length;
  const kycQueue = profiles.filter((p) => p.kyc_status === 'pending');
  const openReports = reports.filter((r) => ['open', 'reviewing'].includes(r.status));
  const openDisputes = disputes.filter((d) => ['open', 'under_review'].includes(d.status));
  const openModerationCount = openReports.length + legacyReports.length + openDisputes.length;

  const completedBookings = bookings.filter((b) => b.status === 'completed');
  const escrowVolume = bookings.reduce((s, b) => s + Number(b.deposit_mad || 0), 0);
  const commissionRevenue = completedBookings.reduce((s, b) => s + Number(b.platform_commission_mad || 0), 0);

  const filteredProfiles = useMemo(() => {
    return profiles.filter((p) => {
      if (userFilter === 'active' && ['suspended', 'banned'].includes(p.account_status)) return false;
      if (userFilter === 'suspended' && !['suspended', 'banned'].includes(p.account_status)) return false;
      if (userFilter === 'pending_kyc' && p.kyc_status !== 'pending') return false;
      if (userFilter === 'approved' && !['approved', 'verified'].includes(p.kyc_status)) return false;
      if (!userSearch.trim()) return true;
      const q = userSearch.toLowerCase();
      return `${p.full_name} ${p.email} ${p.city} ${p.role} ${p.phone}`.toLowerCase().includes(q);
    });
  }, [profiles, userFilter, userSearch]);

  const reportedItemIds = useMemo(() => {
    const ids = new Set(legacyReports.map((r) => r.subject?.replace('REPORT:', '')));
    openReports.forEach((r) => {
      if (r.target_item_id) ids.add(r.target_item_id);
    });
    return ids;
  }, [legacyReports, openReports]);

  const pendingReviewItems = items.filter((i) =>
    requiresModerationReview(i.status, reportedItemIds.has(i.id))
  );
  const reportedItemsList = items.filter((i) => reportedItemIds.has(i.id));

  const filteredItems = items.filter((item) => {
    if (itemFilter === 'reported' && !reportedItemIds.has(item.id)) return false;
    if (itemFilter === 'pending' && !requiresModerationReview(item.status, reportedItemIds.has(item.id))) {
      return false;
    }
    if (!itemSearch.trim()) return true;
    const q = itemSearch.toLowerCase();
    return `${item.title} ${item.city} ${item.category} ${item.status}`.toLowerCase().includes(q);
  });

  const filteredBookings = bookings.filter((b) => {
    if (!bookingSearch.trim()) return true;
    const q = bookingSearch.toLowerCase();
    const itemTitle = items.find((i) => i.id === b.item_id)?.title || '';
    return `${b.booking_code} ${b.status} ${itemTitle}`.toLowerCase().includes(q);
  });

  const activeDispute = disputes.find((d) => d.id === activeDisputeId) || disputes[0] || null;
  const beforeUrl = selectedDisputeLogs.find((l) => l.stage === 'before')?.photo_url || '';
  const afterUrl = selectedDisputeLogs.find((l) => l.stage === 'after')?.photo_url || '';

  const chatThreads = useMemo(() => {
    const q = chatUserSearch.trim().toLowerCase();
    const list = profiles
      .filter((p) => p.id !== currentAdmin?.id && p.role !== 'admin')
      .map((u) => {
        const meta = adminInboxMap[u.id] || null;
        return {
          user: u,
          conversationId: meta?.conversationId || null,
          lastMessageContent: meta?.lastMessageContent || '',
          lastMessageSenderId: meta?.lastMessageSenderId || null,
          lastMessageAt: meta?.lastMessageAt || null,
          unreadCount: Number(meta?.unreadCount || 0),
        };
      })
      .filter((entry) => {
        if (!q) return true;
        const { user: u, lastMessageContent } = entry;
        return `${u.full_name || ''} ${u.business_name || ''} ${u.email || ''} ${u.city || ''} ${lastMessageContent || ''}`
          .toLowerCase()
          .includes(q);
      });

    list.sort((a, b) => {
      const aTs = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const bTs = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      if (aTs !== bTs) return bTs - aTs;
      const aCreated = a.user?.created_at ? new Date(a.user.created_at).getTime() : 0;
      const bCreated = b.user?.created_at ? new Date(b.user.created_at).getTime() : 0;
      return bCreated - aCreated;
    });

    return list;
  }, [profiles, currentAdmin?.id, adminInboxMap, chatUserSearch]);

  const totalUnreadChatCount = useMemo(
    () => Object.values(adminInboxMap).reduce((sum, entry) => sum + Number(entry?.unreadCount || 0), 0),
    [adminInboxMap]
  );

  const getKycStatusLabel = (status) => {
    const normalized = String(status || 'unverified').toLowerCase();
    if (['approved', 'verified'].includes(normalized)) {
      return tr('KYC: Verified', 'KYC : Vérifié', 'التوثيق: موثق');
    }
    if (normalized === 'pending') {
      return tr('KYC: Pending', 'KYC : En attente', 'التوثيق: قيد المراجعة');
    }
    if (normalized === 'rejected') {
      return tr('KYC: Rejected', 'KYC : Refusé', 'التوثيق: مرفوض');
    }
    return tr('KYC: Unverified', 'KYC : Non vérifié', 'التوثيق: غير موثق');
  };

  const tabs = [
    { id: 'overview', label: tr('Overview & KYC', 'Vue & KYC', 'نظرة عامة والتوثيق'), icon: LayoutDashboard, badge: kycQueue.length },
    { id: 'users', label: tr('Users', 'Utilisateurs', 'المستخدمون'), icon: Users, badge: profiles.length },
    { id: 'catalog', label: tr('Items & Bookings', 'Annonces & Résas', 'الإعلانات والحجوزات'), icon: Package, badge: activeBookingsCount },
    { id: 'moderation', label: tr('Reports & Disputes', 'Signalements & Litiges', 'البلاغات والنزاعات'), icon: Flag, badge: openModerationCount },
    { id: 'chat-moderation', label: tr('Chat Security & Appeals', 'Sécurité Chat & Recours', 'أمان المحادثات والاعتراضات'), icon: ShieldAlert, badge: pendingAppealsCount },
    {
      id: 'chat',
      label: tr('Support Chat', 'Chat Direct', 'المحادثة المباشرة'),
      icon: MessageSquare,
      badge: totalUnreadChatCount,
      alertDot: totalUnreadChatCount > 0,
    },
    { id: 'audit', label: tr('Audit Log', 'Journal d’Audit', 'سجل الرقابة'), icon: ClipboardList, badge: 0 },
    { id: 'settings', label: tr('Settings', 'Paramètres', 'الإعدادات'), icon: Settings, badge: 0, alertDot: maintenanceMode },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-rose-400">
            {tr('Role-Protected Administration', 'Administration Sécurisée', 'إدارة محمية بالصلاحيات')}
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 dark:text-white mt-1">
            {tr('LOOPA Admin Control Center', 'Centre de Contrôle LOOPA', 'مركز تحكم إدارة LOOPA')}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          {unreadAdminAlerts > 0 && (
            <button
              type="button"
              onClick={markAdminAlertsRead}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#E84393]/15 border border-[#E84393]/35 px-3 py-1 text-[#E84393] hover:bg-[#E84393] hover:text-white transition-colors font-sans font-semibold"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              {tr(`Mark Alerts Read (${unreadAdminAlerts})`, `Marquer alertes lues (${unreadAdminAlerts})`, `تحديد التنبيهات كمقروءة (${unreadAdminAlerts})`)}
            </button>
          )}
          <span className="rounded-full glass-pill px-3 py-1 text-emerald-400">
            {tr('Escrow:', 'Séquestre :', 'الضمان:')} {escrowVolume.toLocaleString()} {tr('MAD', 'MAD', 'درهم')}
          </span>
          <span className="rounded-full glass-pill px-3 py-1 text-[#F97316]">
            {tr('15% Fee:', 'Comm. 15% :', 'العمولة:')} {commissionRevenue.toLocaleString()} {tr('MAD', 'MAD', 'درهم')}
          </span>
        </div>
      </div>

      {/* Live 6-Card KPI Overview */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: tr('Active Users', 'Utilisateurs Actifs', 'مستخدمون نشطون'), val: activeUsersCount, tone: 'text-emerald-400' },
          { label: tr('Total Users', 'Total Utilisateurs', 'إجمالي المستخدمين'), val: profiles.length, tone: 'text-slate-900 dark:text-white' },
          { label: tr('Active / Total Items', 'Annonces Actives / Total', 'الإعلانات النشطة / الكل'), custom: `${activeItemsCount} / ${items.length}`, tone: 'text-sky-400' },
          { label: tr('Active Bookings', 'Réservations Actives', 'الحجوزات الجارية'), val: activeBookingsCount, tone: 'text-[#F97316]' },
          { label: tr('Pending KYC', 'KYC en Attente', 'طلبات توثيق معلقة'), val: kycQueue.length, tone: 'text-amber-400' },
          { label: tr('Open Reports', 'Signalements Ouverts', 'البلاغات المفتوحة'), val: openModerationCount, tone: 'text-rose-400' },
        ].map((k) => (
          <SpotlightCard key={k.label} className="p-4">
            <p className="text-[11px] text-slate-400 truncate">{k.label}</p>
            <p className={`mt-1 font-mono text-xl font-extrabold ${k.tone}`}>
              {k.custom ? k.custom : <AnimatedCounter value={k.val} />}
            </p>
          </SpotlightCard>
        ))}
      </div>

      {/* Admin Workspace Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        <div className="inline-flex rounded-2xl p-1.5 glass-pill gap-1">
          {tabs.map((tb) => {
            const Icon = tb.icon;
            const active = activeTab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => handleSelectTab(tb.id)}
                className={`relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                  active ? 'text-white' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="adminTabPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-xl bg-loop-gradient z-0 shadow-sm"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">{tb.label}</span>
                {tb.alertDot && (
                  <span
                    aria-label="Unread alert active"
                    className="relative z-10 flex h-2 w-2"
                  >
                    <span
                      className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                        active ? 'bg-white' : 'bg-amber-400'
                      }`}
                    />
                    <span
                      className={`relative inline-flex rounded-full h-2 w-2 ${
                        active ? 'bg-white' : 'bg-rose-500'
                      }`}
                    />
                  </span>
                )}
                {tb.badge > 0 && (
                  <span className={`relative z-10 px-1.5 py-0.5 rounded-full text-[10px] font-mono ${active ? 'bg-white/20 text-white' : 'bg-[#E84393]/20 text-[#E84393]'}`}>
                    {tb.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Overview (Status Strip + KYC Queue + Disputes) */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <MaintenanceStatusStrip
            onManageSettings={() => handleSelectTab('settings')}
            onAfterChange={loadAll}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Pending KYC Queue */}
          <SpotlightCard className="lg:col-span-5" innerClassName="p-6 space-y-4">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-400" />
              {tr('Pending KYC Queue', 'Demandes CIN en Attente', 'طلبات التوثيق المعلقة')} ({kycQueue.length})
            </h2>

            {kycQueue.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                {tr('No pending CIN verifications.', 'Aucune demande KYC en attente.', 'لا توجد طلبات توثيق معلقة.')}
              </p>
            ) : (
              <div className="space-y-3">
                {kycQueue.map((p) => (
                  <div key={p.id} className="rounded-2xl bg-slate-100 dark:bg-white/5 p-4 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <UserAvatarThumb profile={p} />
                        <div>
                          <span className="font-bold block">{p.full_name || p.email}</span>
                          <span className="font-mono text-[11px] text-amber-400">{p.city}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAuditUser(p)}
                        className="inline-flex items-center gap-1 rounded-full glass-pill px-2.5 py-1 text-[11px] font-semibold text-[#E84393] hover:border-[#E84393]"
                      >
                        <Eye className="w-3 h-3" /> {tr('Inspect Docs', 'Voir Docs', 'فحص الوثائق')}
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={kycBusy}
                        onClick={() => handleKycDecision(p, true)}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-500 py-2 font-bold text-white hover:bg-emerald-600"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> {tr('Approve', 'Approuver', 'موافقة')}
                      </button>
                      <button
                        type="button"
                        disabled={kycBusy}
                        onClick={() => setAuditUser(p)}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-rose-500 py-2 font-bold text-white hover:bg-rose-600"
                      >
                        <XCircle className="w-3.5 h-3.5" /> {tr('Reject', 'Refuser', 'رفض')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SpotlightCard>

          {/* Escrow Disputes + Quick Reports Summary */}
          <SpotlightCard className="lg:col-span-7" innerClassName="p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Scale className="w-4 h-4 text-rose-400" />
                {tr('Escrow Disputes & Open Reports', 'Litiges & Signalements', 'النزاعات والبلاغات')} ({openDisputes.length + openReports.length})
              </h2>
              <button
                type="button"
                onClick={() => handleSelectTab('moderation')}
                className="text-xs font-semibold text-[#E84393] hover:underline"
              >
                {tr('Open Full Moderation →', 'Ouvrir Modération →', 'فتح مركز البلاغات ←')}
              </button>
            </div>

            {disputes.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                {tr('No active escrow disputes.', 'Aucun litige actif.', 'لا توجد نزاعات مالية حالياً.')}
              </p>
            ) : (
              <div className="space-y-4">
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {disputes.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => inspectDispute(d)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-semibold border shrink-0 ${
                        activeDispute?.id === d.id ? 'bg-rose-500 text-white border-transparent' : 'glass-pill'
                      }`}
                    >
                      {d.reason} ({d.status})
                    </button>
                  ))}
                </div>

                {activeDispute && (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-500 dark:text-slate-300">{activeDispute.description}</p>
                    <BeforeAfterSlider beforeUrl={beforeUrl} afterUrl={afterUrl} />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => resolveDispute(activeDispute, 'resolved_renter')}
                        className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white"
                      >
                        {tr('Refund Renter', 'Rembourser Locataire', 'إرجاع للمكتري')}
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveDispute(activeDispute, 'resolved_owner')}
                        className="rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-white"
                      >
                        {tr('Award Owner', 'Attribuer Propriétaire', 'تعويض المالك')}
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveDispute(activeDispute, 'split')}
                        className="rounded-xl glass-pill px-3.5 py-2 text-xs font-bold"
                      >
                        {tr('50/50 Split', 'Partage 50/50', 'تقسيم 50/50')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </SpotlightCard>
        </div>
        </div>
      )}

      {/* TAB 2: User Account Management */}
      {activeTab === 'users' && (
        <SpotlightCard innerClassName="p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-2">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                {tr('User Account Management', 'Gestion des Comptes Utilisateurs', 'إدارة حسابات المستخدمين')} ({filteredProfiles.length})
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: tr('All', 'Tous', 'الكل') },
                  { id: 'active', label: tr('Active', 'Actifs', 'نشط') },
                  { id: 'suspended', label: tr('Suspended', 'Suspendus', 'معلق') },
                  { id: 'pending_kyc', label: tr('Pending KYC', 'KYC en attente', 'توثيق معلق') },
                  { id: 'approved', label: tr('Verified', 'Vérifiés', 'موثقون') },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setUserFilter(f.id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                      userFilter === f.id ? 'bg-loop-gradient text-white' : 'glass-pill text-slate-400'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="relative w-full md:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-2.5" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder={tr('Search name, email, city...', 'Chercher nom ou e-mail...', 'ابحث بالاسم أو البريد...')}
                className="w-full rounded-full glass-pill ps-9 pe-3.5 py-1.5 text-xs focus:outline-none focus:border-[#E84393]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-start text-xs">
              <thead className="text-slate-400 border-b border-slate-200 dark:border-white/10">
                <tr>
                  <th className="py-2 pe-3">{tr('User', 'Utilisateur', 'المستخدم')}</th>
                  <th className="py-2 px-3">{tr('Contact', 'Contact', 'الاتصال')}</th>
                  <th className="py-2 px-3">{tr('Role', 'Rôle', 'الدور')}</th>
                  <th className="py-2 px-3">{tr('Status / KYC', 'Statut / KYC', 'الحالة والتوثيق')}</th>
                  <th className="py-2 ps-3">{tr('Actions', 'Actions', 'الإجراءات')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                {filteredProfiles.map((p) => {
                  const hasDocs = Boolean(p.cin_doc_url || p.selfie_url);
                  const isSuspended = ['suspended', 'banned'].includes(p.account_status);
                  const isApproved = ['approved', 'verified'].includes(p.kyc_status);
                  return (
                    <tr key={p.id}>
                      <td className="py-2.5 pe-3">
                        <div className="flex items-center gap-2.5">
                          <UserAvatarThumb profile={p} />
                          <div>
                            <Link to={`/owners/${p.id}`} className="font-semibold text-slate-900 dark:text-white hover:text-[#E84393] block max-w-[160px] truncate">
                              {p.full_name || 'Member'}
                            </Link>
                            <span className="text-[10px] text-slate-400">{p.city}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-400">
                        <div>{p.email}</div>
                        {p.phone && <div dir="ltr" className="text-[10px] inline-block">{p.phone}</div>}
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={p.role}
                          disabled={p.id === currentAdmin?.id}
                          onChange={(e) => handleRoleChange(p, e.target.value)}
                          title={
                            p.id === currentAdmin?.id
                              ? tr('Cannot change your own admin role', 'Rôle admin actuel protégé', 'صلاحية حسابك محمية')
                              : undefined
                          }
                          className="rounded-lg bg-slate-100 dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-2 py-1 text-xs disabled:opacity-50"
                        >
                          <option value="user">{tr('user', 'utilisateur', 'مستخدم')}</option>
                          <option value="business">{tr('business', 'entreprise', 'شركة / متجر')}</option>
                          <option value="admin">{tr('admin', 'admin', 'مشرف')}</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3 font-mono space-y-1">
                        <div>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${isSuspended ? 'bg-rose-500/20 text-rose-400' : 'bg-emerald-500/15 text-emerald-400'}`}>
                            {p.account_status === 'banned'
                              ? tr('Banned', 'Banni', 'محظور')
                              : isSuspended
                                ? tr('Suspended', 'Suspendu', 'معلق')
                                : p.account_status === 'warned'
                                  ? tr('Warned', 'Averti', 'محذر')
                                  : tr('Active', 'Actif', 'نشط')}
                          </span>
                        </div>
                        <div className={`text-[10px] ${isApproved ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {getKycStatusLabel(p.kyc_status)}
                        </div>
                      </td>
                      <td className="py-2.5 ps-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {hasDocs && (
                            <button
                              type="button"
                              onClick={() => setAuditUser(p)}
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 text-sky-400 hover:bg-sky-500 hover:text-white px-2 py-1 text-[11px] font-bold transition-colors"
                            >
                              <Eye className="w-3 h-3" /> {tr('KYC', 'KYC', 'الوثائق')}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => openStealthChatWithUser(p)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#E84393]/15 text-[#E84393] hover:bg-[#E84393] hover:text-white px-2 py-1 text-[11px] font-bold transition-colors"
                          >
                            <MessageSquare className="w-3 h-3" /> {tr('Chat', 'Message', 'مراسلة')}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setActionUserTarget({ profile: p, mode: 'edit_profile' });
                              setActionNote(p.profile_edit_note || '');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 text-amber-400 hover:bg-amber-500 hover:text-white px-2 py-1 text-[11px] font-bold transition-colors"
                          >
                            <Edit3 className="w-3 h-3" /> {tr('Req Edit', 'Modif.', 'طلب تعديل')}
                          </button>

                          {p.email && (
                            <button
                              type="button"
                              disabled={sendingResetUserId === p.id}
                              onClick={() => setResetPasswordTarget(p)}
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 text-sky-400 hover:bg-sky-500 hover:text-white px-2 py-1 text-[11px] font-bold transition-colors disabled:opacity-50"
                            >
                              {sendingResetUserId === p.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <KeyRound className="w-3 h-3" />
                              )}
                              <span>{tr('Reset Password', 'Réinitialiser MDP', 'إعادة تعيين كلمة المرور')}</span>
                            </button>
                          )}

                          {p.id !== currentAdmin?.id && (
                            isSuspended ? (
                              <button
                                type="button"
                                onClick={() => handleToggleSuspend(p, false)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500 hover:text-white px-2 py-1 text-[11px] font-bold transition-colors"
                              >
                                <CheckCircle2 className="w-3 h-3" /> {tr('Unsuspend', 'Réactiver', 'إلغاء التعليق')}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setActionUserTarget({ profile: p, mode: 'suspend' });
                                  setActionNote('');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 text-amber-400 hover:bg-rose-500 hover:text-white px-2 py-1 text-[11px] font-bold transition-colors"
                              >
                                <Ban className="w-3 h-3" /> {tr('Suspend', 'Suspendre', 'تعليق')}
                              </button>
                            )
                          )}

                          {p.id !== currentAdmin?.id && (
                            confirmDeleteUserId === p.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={deletingUserId === p.id}
                                  onClick={() => handleDeleteAccount(p)}
                                  className="rounded-lg bg-rose-600 px-2 py-1 text-[11px] font-bold text-white"
                                >
                                  {tr('Confirm', 'Confirmer', 'تأكيد')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUserId(null)}
                                  className="rounded-lg glass-pill px-2 py-1 text-[11px]"
                                >
                                  {tr('No', 'Non', 'لا')}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUserId(p.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500 hover:text-white px-2 py-1 text-[11px] font-bold transition-colors"
                              >
                                <Trash2 className="w-3 h-3" /> {tr('Delete', 'Suppr.', 'حذف')}
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SpotlightCard>
      )}

      {/* TAB 3: Item & Booking Management */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          <SpotlightCard innerClassName="p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#F97316]" />
                  {tr('Items Moderation & Catalog', 'Modération & Catalogue', 'إدارة الإعلانات')} ({filteredItems.length})
                </h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  {[
                    { id: 'all', label: `${tr('All', 'Tout', 'الكل')} (${items.length})` },
                    { id: 'reported', label: `${tr('Reported', 'Signalés', 'المبلغ عنها')} (${reportedItemsList.length})` },
                    { id: 'pending', label: `${tr('Pending / Edits', 'En attente', 'قيد المراجعة')} (${pendingReviewItems.length})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setItemFilter(f.id)}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                        itemFilter === f.id ? 'bg-loop-gradient text-white' : 'glass-pill text-slate-400'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-2.5" />
                <input
                  type="text"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder={tr('Search items...', 'Chercher annonces...', 'ابحث في الإعلانات...')}
                  className="w-full rounded-full glass-pill ps-9 pe-3.5 py-1.5 text-xs focus:outline-none focus:border-[#E84393]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-start text-xs">
                <thead className="text-slate-400 border-b border-slate-200 dark:border-white/10">
                  <tr>
                    <th className="py-2 pe-3">{tr('Item', 'Article', 'المنتج')}</th>
                    <th className="py-2 px-3">{tr('Owner', 'Propriétaire', 'المالك')}</th>
                    <th className="py-2 px-3">{tr('Rate', 'Tarif', 'السعر')}</th>
                    <th className="py-2 px-3">{tr('Status', 'Statut', 'الحالة')}</th>
                    <th className="py-2 ps-3">{tr('Actions', 'Actions', 'الإجراءات')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                  {filteredItems.map((item) => {
                    const poster = profiles.find((p) => p.id === item.owner_id);
                    return (
                      <tr key={item.id}>
                        <td className="py-2.5 pe-3 font-semibold">
                          <button
                            type="button"
                            onClick={() => {
                              setInspectItem(item);
                              setEditNote('');
                            }}
                            className="text-start hover:text-[#E84393]"
                          >
                            {item.title}
                          </button>
                          {reportedItemIds.has(item.id) && (
                            <span className="ms-2 inline-block rounded-full bg-rose-500/20 text-rose-400 px-2 py-0.5 text-[10px] font-mono">
                              {tr('Reported', 'Signalé', 'مبلغ عنه')}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-400">
                          <span className="font-medium text-slate-700 dark:text-slate-200">{poster?.full_name || 'User'}</span>
                          <span className="block text-[10px] font-mono">{item.city}</span>
                        </td>
                        <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                          {item.daily_price_mad} {tr('MAD', 'MAD', 'درهم')}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${getItemStatusMeta(item.status, tr).badgeClass}`}>
                            {getItemStatusMeta(item.status, tr).label}
                          </span>
                        </td>
                        <td className="py-2.5 ps-3">
                          <div className="flex items-center gap-2">
                            {item.status !== 'available' && (
                              <button
                                type="button"
                                onClick={() => handleSetItemStatus(item, 'available')}
                                className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-emerald-400 hover:bg-emerald-500 hover:text-white font-semibold"
                              >
                                {tr('Approve', 'Approuver', 'موافقة')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setInspectItem(item);
                                setEditNote('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2.5 py-1 text-sky-400 hover:bg-sky-500 hover:text-white font-semibold"
                            >
                              <Eye className="w-3.5 h-3.5" /> {tr('Inspect / Req Edit', 'Inspecter', 'فحص / طلب تعديل')}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeListing(item.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1 text-rose-400 hover:bg-rose-500 hover:text-white font-semibold"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> {tr('Delete', 'Suppr.', 'حذف')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SpotlightCard>

          {/* Live Bookings Monitor */}
          <SpotlightCard innerClassName="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#E84393]" />
                {tr('Live Bookings Monitor', 'Suivi des Réservations en Direct', 'متابعة الحجوزات المباشرة')} ({filteredBookings.length})
              </h2>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-2.5" />
                <input
                  type="text"
                  value={bookingSearch}
                  onChange={(e) => setBookingSearch(e.target.value)}
                  placeholder={tr('Search LP-code or status...', 'Chercher code LP-...', 'ابحث برمز الحجز...')}
                  className="w-full rounded-full glass-pill ps-9 pe-3.5 py-1.5 text-xs focus:outline-none focus:border-[#E84393]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-start text-xs">
                <thead className="text-slate-400 border-b border-slate-200 dark:border-white/10">
                  <tr>
                    <th className="py-2 pe-3">{tr('Code', 'Code', 'الرمز')}</th>
                    <th className="py-2 px-3">{tr('Item', 'Article', 'المنتج')}</th>
                    <th className="py-2 px-3">{tr('Renter -> Owner', 'Locataire -> Propriétaire', 'المكتري ← المالك')}</th>
                    <th className="py-2 px-3">{tr('Dates', 'Dates', 'التواريخ')}</th>
                    <th className="py-2 px-3">{tr('Total', 'Total', 'المبلغ')}</th>
                    <th className="py-2 ps-3">{tr('Status', 'Statut', 'الحالة')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                  {filteredBookings.map((b) => {
                    const itemObj = items.find((i) => i.id === b.item_id);
                    const renter = profiles.find((p) => p.id === b.renter_id);
                    const owner = profiles.find((p) => p.id === b.owner_id);
                    return (
                      <tr key={b.id}>
                        <td className="py-2.5 pe-3 font-mono font-bold text-[#F97316]">{b.booking_code}</td>
                        <td className="py-2.5 px-3 font-semibold">{itemObj?.title || 'Item'}</td>
                        <td className="py-2.5 px-3 text-slate-400">
                          {renter?.full_name || 'Renter'} → {owner?.full_name || 'Owner'}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">{b.start_date} → {b.end_date}</td>
                        <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                          {b.total_paid_mad} {tr('MAD', 'MAD', 'درهم')}
                        </td>
                        <td className="py-2.5 ps-3">
                          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase">
                            {(b.status || '').replace('_', ' ')}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SpotlightCard>
        </div>
      )}

      {/* TAB 4: Reports & Disputes Moderation */}
      {activeTab === 'moderation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Structured Reports Queue (Items + User Profiles) */}
          <SpotlightCard className="lg:col-span-7" innerClassName="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Flag className="w-4 h-4 text-rose-400" />
                {tr('User Reports Queue (Items & Profiles)', 'Signalements Utilisateurs (Annonces & Profils)', 'بلاغات المستخدمين (الإعلانات والحسابات)')} ({openReports.length + legacyReports.length})
              </h2>
              <div className="inline-flex rounded-full p-1 glass-pill text-[11px] font-bold">
                {[
                  {
                    id: 'open',
                    label: `${tr('Open', 'Ouverts', 'مفتوحة')} (${openReports.length + legacyReports.length})`,
                  },
                  {
                    id: 'closed',
                    label: `${tr('Closed', 'Fermés', 'مغلقة')} (${reports.filter((r) => !['open', 'reviewing'].includes(r.status)).length})`,
                  },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReportFilter(f.id)}
                    className={`px-3 py-1 rounded-full transition-colors ${
                      reportFilter === f.id
                        ? 'bg-loop-gradient text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const displayedReports =
                reportFilter === 'closed'
                  ? reports.filter((r) => !['open', 'reviewing'].includes(r.status))
                  : openReports;

              if (displayedReports.length === 0 && (reportFilter === 'closed' || legacyReports.length === 0)) {
                return (
                  <p className="text-xs text-slate-400 py-8 text-center">
                    {reportFilter === 'closed'
                      ? tr('No closed reports yet.', 'Aucun signalement fermé.', 'لا توجد بلاغات مغلقة بعد.')
                      : tr('No open reports. All caught up!', 'Aucun signalement ouvert.', 'لا توجد بلاغات مفتوحة حالياً!')}
                  </p>
                );
              }

              return (
              <div className="space-y-3">
                {displayedReports.map((rep) => {
                  const reporter = profiles.find((p) => p.id === rep.reporter_id);
                  const targetItem = rep.target_item_id ? items.find((i) => i.id === rep.target_item_id) : null;
                  const targetUser = rep.target_user_id ? profiles.find((p) => p.id === rep.target_user_id) : null;
                  const isOpen = ['open', 'reviewing'].includes(rep.status);

                  return (
                    <div key={rep.id} className="rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 p-4 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-rose-500/15 text-rose-400 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase">
                            {rep.target_type}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">{rep.reason}</span>
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono uppercase ${isOpen ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/15 text-emerald-400'}`}>
                          {rep.status}
                        </span>
                      </div>

                      {rep.description && <p className="text-slate-600 dark:text-slate-300">{rep.description}</p>}

                      <div className="text-[11px] text-slate-400 flex flex-wrap gap-3">
                        <span>{tr('Reporter:', 'Signalé par :', 'المبلّغ:')} {reporter?.full_name || reporter?.email || 'Member'}</span>
                        {targetItem && <span>{tr('Item:', 'Article :', 'المنتج:')} <strong>{targetItem.title}</strong></span>}
                        {targetUser && <span>{tr('User:', 'Compte :', 'الحساب:')} <strong>{targetUser.full_name || targetUser.email}</strong></span>}
                      </div>

                      {isOpen && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleReportResolution(rep, 'dismissed', 'Dismissed by Admin')}
                            className="rounded-lg glass-pill px-3 py-1.5 text-[11px] font-bold"
                          >
                            {tr('Dismiss', 'Ignorer', 'تجاهل')}
                          </button>
                          {targetItem && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setInspectItem(targetItem);
                                  setEditNote(`Report notice: ${rep.reason}`);
                                }}
                                className="rounded-lg bg-amber-500/20 text-amber-400 px-3 py-1.5 text-[11px] font-bold hover:bg-amber-500 hover:text-white"
                              >
                                {tr('Inspect / Req Edit', 'Demander Modif.', 'طلب تعديل')}
                              </button>
                              <button
                                type="button"
                                onClick={() => removeListing(targetItem.id)}
                                className="rounded-lg bg-rose-500/20 text-rose-400 px-3 py-1.5 text-[11px] font-bold hover:bg-rose-500 hover:text-white"
                              >
                                {tr('Delete Item', 'Suppr. Article', 'حذف الإعلان')}
                              </button>
                            </>
                          )}
                          {targetUser && targetUser.id !== currentAdmin?.id && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setActionUserTarget({ profile: targetUser, mode: 'edit_profile', reportId: rep.id });
                                  setActionNote(`Profile report: ${rep.reason}`);
                                }}
                                className="rounded-lg bg-amber-500/20 text-amber-400 px-3 py-1.5 text-[11px] font-bold hover:bg-amber-500 hover:text-white"
                              >
                                {tr('Req Profile Edit', 'Modif. Profil', 'تعديل الملف')}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActionUserTarget({ profile: targetUser, mode: 'suspend', reportId: rep.id });
                                  setActionNote(rep.reason);
                                }}
                                className="rounded-lg bg-rose-500 px-3 py-1.5 text-[11px] font-bold text-white"
                              >
                                {tr('Suspend User', 'Suspendre', 'تعليق المستخدم')}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              );
            })()}
          </SpotlightCard>

          {/* Escrow Disputes Resolution */}
          <SpotlightCard className="lg:col-span-5" innerClassName="p-6 space-y-4">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Scale className="w-4 h-4 text-rose-400" />
              {tr('Booking Escrow Disputes', 'Litiges de Séquestre', 'نزاعات الضمان')} ({disputes.length})
            </h2>
            {disputes.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">{tr('No disputes open.', 'Aucun litige.', 'لا توجد نزاعات.')}</p>
            ) : (
              <div className="space-y-4">
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {disputes.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => inspectDispute(d)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold border shrink-0 ${
                        activeDispute?.id === d.id ? 'bg-rose-500 text-white border-transparent' : 'glass-pill'
                      }`}
                    >
                      {d.reason} ({d.status})
                    </button>
                  ))}
                </div>
                {activeDispute && (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-500 dark:text-slate-300">{activeDispute.description}</p>
                    <BeforeAfterSlider beforeUrl={beforeUrl} afterUrl={afterUrl} />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => resolveDispute(activeDispute, 'resolved_renter')} className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-white">
                        {tr('Refund Renter', 'Rembourser', 'إرجاع للمكتري')}
                      </button>
                      <button type="button" onClick={() => resolveDispute(activeDispute, 'resolved_owner')} className="rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-white">
                        {tr('Award Owner', 'Propriétaire', 'للمالك')}
                      </button>
                      <button type="button" onClick={() => resolveDispute(activeDispute, 'split')} className="rounded-xl glass-pill px-3 py-2 text-xs font-bold">
                        50/50
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </SpotlightCard>
        </div>
      )}

      {/* TAB 4B: AI Chat Security & Appeals */}
      {activeTab === 'chat-moderation' && (
        <ModerationIncidentsPanel
          profiles={profiles}
          onAfterChange={loadAll}
          onPendingCountChange={setPendingAppealsCount}
        />
      )}

      {/* TAB 5: Direct Admin-to-User Chat (Stealth Read Mode) */}
      {activeTab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <SpotlightCard className="lg:col-span-4" innerClassName="p-4 space-y-3">
            <div className="space-y-2">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <EyeOff className="w-4 h-4 text-amber-400" />
                {tr('Stealth Admin Chat', 'Chat Admin Discret', 'المحادثة الخفية للإدارة')}
              </h2>
              <p className="text-[11px] text-slate-400">
                {tr(
                  'Read receipts ("Seen") are strictly hidden from users in Admin chats.',
                  'Les accusés de lecture ("Vu") sont masqués aux utilisateurs.',
                  'إشعارات القراءة (مقروءة) معطلة تماماً ولا تظهر للمستخدمين.'
                )}
              </p>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-2.5" />
                <input
                  type="text"
                  value={chatUserSearch}
                  onChange={(e) => setChatUserSearch(e.target.value)}
                  placeholder={tr('Pick user to message...', 'Choisir un utilisateur...', 'اختر مستخدماً للمراسلة...')}
                  className="w-full rounded-full glass-pill ps-9 pe-3 py-1.5 text-xs focus:outline-none focus:border-[#E84393]"
                />
              </div>
            </div>

            <div className="space-y-1.5 max-h-[420px] overflow-y-auto pe-1 no-scrollbar">
              {chatThreads.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  {tr('No matching conversations.', 'Aucune conversation trouvée.', 'لا توجد محادثات مطابقة.')}
                </p>
              ) : (
                chatThreads.map((entry) => {
                  const u = entry.user;
                  const selected = chatTargetUser?.id === u.id;
                  const hasUnread = entry.unreadCount > 0;
                  const displayName =
                    u.full_name?.trim() || u.business_name?.trim() || u.email?.split('@')[0] || u.email;
                  const previewBody = formatChatPreviewText(entry.lastMessageContent, tr);
                  const sentByAdmin =
                    entry.lastMessageSenderId && adminIdsRef.current.has(entry.lastMessageSenderId);
                  const previewLine = previewBody
                    ? sentByAdmin
                      ? `${tr('You:', 'Vous :', 'أنت:')} ${previewBody}`
                      : previewBody
                    : u.email;
                  const relTime = formatShortRelativeTime(entry.lastMessageAt, lang, tr);

                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => openStealthChatWithUser(u, entry.conversationId)}
                      className={`w-full rounded-2xl p-2.5 text-start border transition-colors flex items-center gap-2.5 ${
                        selected
                          ? 'border-[#E84393] bg-[#E84393]/10'
                          : hasUnread
                            ? 'border-[#E84393]/40 bg-[#E84393]/[0.06] hover:bg-[#E84393]/10'
                            : 'border-slate-200/70 dark:border-white/10 hover:bg-slate-100/70 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <UserAvatarThumb profile={u} />
                        {hasUnread && (
                          <span
                            aria-label="Unread message"
                            className="absolute -top-0.5 -end-0.5 z-10 flex h-3 w-3"
                          >
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E84393] opacity-75" />
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-[#E84393] ring-2 ring-white dark:ring-[#12151F]" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {hasUnread && (
                              <span className="w-2 h-2 rounded-full bg-[#E84393] shrink-0" />
                            )}
                            <p
                              className={`text-xs text-slate-900 dark:text-white truncate ${
                                hasUnread ? 'font-extrabold' : 'font-bold'
                              }`}
                            >
                              {displayName}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {relTime && (
                              <span
                                className={`text-[10px] font-mono ${
                                  hasUnread ? 'text-[#E84393] font-bold' : 'text-slate-400'
                                }`}
                              >
                                {relTime}
                              </span>
                            )}
                            {hasUnread && (
                              <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#E84393] text-[10px] font-mono font-bold text-white inline-flex items-center justify-center">
                                {entry.unreadCount > 99 ? '99+' : entry.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                        <p
                          className={`text-[11px] truncate mt-0.5 ${
                            hasUnread
                              ? 'font-semibold text-slate-800 dark:text-slate-100'
                              : previewBody
                                ? 'text-slate-500 dark:text-slate-400'
                                : 'font-mono text-[10px] text-slate-400'
                          }`}
                        >
                          {previewLine}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </SpotlightCard>

          <SpotlightCard className="lg:col-span-8" innerClassName="p-5 sm:p-6">
            {activeConvId && chatTargetUser ? (
              <div
                onClick={() => {
                  if ((adminInboxMap[chatTargetUser.id]?.unreadCount || 0) > 0) {
                    markAdminChatRead(activeConvId, chatTargetUser.id);
                  }
                }}
                onFocusCapture={() => {
                  if ((adminInboxMap[chatTargetUser.id]?.unreadCount || 0) > 0) {
                    markAdminChatRead(activeConvId, chatTargetUser.id);
                  }
                }}
              >
                <DirectChatBox
                  conversationId={activeConvId}
                  otherUser={chatTargetUser}
                  isAdminThread
                  heightClass="h-[480px]"
                  headerSubtitle={`${chatTargetUser.email} • ${chatTargetUser.city || 'Casablanca'}`}
                />
              </div>
            ) : (
              <div className="h-[480px] flex flex-col items-center justify-center text-center text-xs text-slate-400 gap-2">
                <MessageSquare className="w-8 h-8 opacity-40" />
                <p>{tr('Select any user on the left to initiate or continue a live Stealth Chat.', 'Sélectionnez un utilisateur pour démarrer le chat.', 'اختر أي مستخدم لبدء أو متابعة محادثة مباشرة.')}</p>
              </div>
            )}
          </SpotlightCard>
        </div>
      )}

      {/* TAB 6: Admin Audit Log */}
      {activeTab === 'audit' && (
        <SpotlightCard innerClassName="p-6 space-y-4">
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#E84393]" />
            {tr('Admin Audit Log', 'Journal d’Audit Administration', 'سجل إجراءات الإدارة')} ({auditLogs.length})
          </h2>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              {tr('No admin actions logged yet.', 'Aucune action enregistrée.', 'لا توجد إجراءات مسجلة بعد.')}
            </p>
          ) : (
            <div className="space-y-2">
              {auditLogs.map((log) => (
                <div key={log.id} className="rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#E84393]/15 text-[#E84393] px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase">
                        {log.action}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-300">
                        {log.target_type} • {log.target_id.slice(0, 12)}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span dir="ltr">{log.admin_email}</span>
                      {log.details && (
                        <span dir="ltr" className="text-left break-all text-slate-500 dark:text-slate-400">
                          • {JSON.stringify(log.details)}
                        </span>
                      )}
                    </div>
                  </div>
                  <span dir="ltr" className="text-[10px] font-mono text-slate-400 tabular-nums text-left">
                    {log.created_at ? new Date(log.created_at).toLocaleString() : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </SpotlightCard>
      )}

      {/* TAB 7: Platform & Maintenance Settings */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          <MaintenanceControlCard onAfterChange={loadAll} />
          <AiConciergeSettingsCard onAfterChange={loadAll} />
          <PlatformSettingsCard onAfterChange={loadAll} />
        </div>
      )}

      {/* User Suspend / Request Profile Edit Drawer */}
      <SlideOverDrawer
        open={Boolean(actionUserTarget)}
        onClose={() => setActionUserTarget(null)}
        title={
          actionUserTarget?.mode === 'suspend'
            ? tr('Suspend User Account', 'Suspendre le Compte', 'تعليق حساب المستخدم')
            : tr('Request Profile Edit', 'Demander Modification Profil', 'طلب تعديل الملف الشخصي')
        }
        subtitle={actionUserTarget?.profile?.email || ''}
        widthClass="max-w-md"
      >
        {actionUserTarget && (
          <form
            onSubmit={
              actionUserTarget.mode === 'suspend'
                ? (e) => {
                    e.preventDefault();
                    handleToggleSuspend(actionUserTarget.profile, true, actionNote, actionUserTarget.reportId || null);
                  }
                : handleRequestProfileEdit
            }
            className="space-y-4 text-xs"
          >
            <p className="text-slate-500 dark:text-slate-300">
              {actionUserTarget.mode === 'suspend'
                ? tr('Provide a reason for suspending this account. Active sessions will be ended immediately.', 'Indiquez la raison de la suspension.', 'أدخل سبب تعليق هذا الحساب.')
                : tr('Write what the user needs to update in their profile. They will receive an instant notification.', 'Indiquez les champs à modifier.', 'اكتب الملاحظة ليقوم المستخدم بتعديل ملفه.')}
            </p>
            <textarea
              rows={3}
              required
              value={actionNote}
              onChange={(e) => setActionNote(e.target.value)}
              placeholder={tr('Write note or reason...', 'Écrivez votre note...', 'اكتب الملاحظة أو السبب...')}
              className="loopa-input"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busyUserAction}
                className={`flex-1 rounded-xl py-2.5 font-bold text-white ${
                  actionUserTarget.mode === 'suspend' ? 'bg-rose-500 hover:bg-rose-600' : 'bg-amber-500 hover:bg-amber-600'
                }`}
              >
                {busyUserAction ? tr('Saving...', 'Envoi...', 'جاري التنفيذ...') : tr('Confirm Action', 'Confirmer', 'تأكيد الإجراء')}
              </button>
              <button
                type="button"
                onClick={() => setActionUserTarget(null)}
                className="rounded-xl glass-pill px-4 py-2.5"
              >
                {tr('Cancel', 'Annuler', 'إلغاء')}
              </button>
            </div>
          </form>
        )}
      </SlideOverDrawer>

      {/* Full Listing Inspection & Ask for Edit Drawer */}
      <SlideOverDrawer
        open={Boolean(inspectItem)}
        onClose={() => setInspectItem(null)}
        title={inspectItem?.title || 'Inspect Listing'}
        subtitle={tr('Full product details & Admin moderation', 'Détails complets & modération', 'تفاصيل المنتج وإجراءات الإدارة')}
        widthClass="max-w-xl"
      >
        {inspectItem && (() => {
          const poster = profiles.find((p) => p.id === inspectItem.owner_id);
          const photos = Array.isArray(inspectItem.photos) ? inspectItem.photos : [];
          return (
            <div className="space-y-5">
              {photos.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {photos.map((url, idx) => (
                    <img
                      key={`${url}-${idx}`}
                      src={url}
                      alt={`${inspectItem.title} ${idx + 1}`}
                      className="w-full h-36 object-cover rounded-2xl bg-[#F6F4EE] border border-slate-200 dark:border-white/10"
                    />
                  ))}
                </div>
              )}

              <div className="rounded-2xl bg-slate-100 dark:bg-[#171A23] border border-slate-200 dark:border-white/10 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-[#E84393]/15 text-[#E84393] px-2.5 py-0.5 font-semibold">
                    {inspectItem.category} • {inspectItem.condition}
                  </span>
                  <span className="font-mono font-bold uppercase text-emerald-400">
                    {inspectItem.status}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200">{inspectItem.description}</p>
                <div className="pt-2 flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5">
                    {inspectItem.daily_price_mad} {tr('MAD/d', 'MAD/j', 'درهم/يوم')}
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5">{inspectItem.city} • {inspectItem.neighborhood}</span>
                  <Link to={`/items/${inspectItem.id}`} className="inline-flex items-center gap-1 text-[#E84393] font-semibold hover:underline ms-auto">
                    {tr('Open Public Page', 'Voir page publique', 'عرض الصفحة العامة')} <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>

              {poster && (
                <div className="rounded-2xl bg-slate-100 dark:bg-[#171A23] border border-slate-200 dark:border-white/10 p-4 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display font-bold text-sm flex items-center gap-1.5">
                      <User className="w-4 h-4 text-[#F97316]" /> {poster.full_name || poster.email}
                    </h4>
                    <button
                      type="button"
                      onClick={() => openStealthChatWithUser(poster)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#E84393]/15 px-2.5 py-1 text-[11px] font-bold text-[#E84393]"
                    >
                      <MessageSquare className="w-3 h-3" /> {tr('Message Owner', 'Contacter', 'مراسلة المالك')}
                    </button>
                  </div>
                  <p className="flex items-center gap-1.5 font-mono text-slate-400"><Mail className="w-3.5 h-3.5" /> {poster.email}</p>
                  {poster.phone && (
                    <p className="flex items-center gap-1.5 font-mono text-slate-400">
                      <Phone className="w-3.5 h-3.5" /> <span dir="ltr">{poster.phone}</span>
                    </p>
                  )}
                  <p className="flex items-center gap-1.5 text-slate-400"><MapPin className="w-3.5 h-3.5" /> {poster.city}</p>
                </div>
              )}

              <form onSubmit={handleRequestEdit} className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3 text-xs">
                <h4 className="font-display font-bold text-sm flex items-center gap-1.5 text-amber-400">
                  <MessageSquareWarning className="w-4 h-4" /> {tr('Ask Owner for Edit', 'Demander Modification', 'طلب تعديل من المالك')}
                </h4>
                <textarea
                  rows={2}
                  required
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder={tr('Write what the owner needs to change...', 'Ce que le propriétaire doit modifier...', 'اكتب التعديلات المطلوبة من المالك...')}
                  className="loopa-input"
                />
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={pauseOnEditReq} onChange={(e) => setPauseOnEditReq(e.target.checked)} className="accent-amber-500" />
                  <span>{tr('Pause listing until owner edits', 'Mettre en pause jusqu’à modification', 'إيقاف الإعلان مؤقتاً حتى يتم التعديل')}</span>
                </label>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button type="submit" disabled={sendingEditReq} className="flex-1 rounded-xl bg-amber-500 py-2.5 px-4 font-bold text-white hover:bg-amber-600 disabled:opacity-50">
                    {sendingEditReq ? tr('Sending...', 'Envoi...', 'جاري الإرسال...') : tr('Send Edit Request', 'Envoyer Demande', 'إرسال طلب التعديل')}
                  </button>
                  {inspectItem.status !== 'available' && (
                    <button type="button" onClick={() => handleSetItemStatus(inspectItem, 'available')} className="rounded-xl bg-emerald-500 py-2.5 px-4 font-bold text-white">
                      {tr('Approve Live', 'Publier', 'نشر الإعلان')}
                    </button>
                  )}
                  {inspectItem.status !== 'rejected' && (
                    <button type="button" onClick={() => handleSetItemStatus(inspectItem, 'rejected')} className="rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30 py-2.5 px-4 font-bold hover:bg-rose-500 hover:text-white">
                      {tr('Reject', 'Refuser', 'رفض')}
                    </button>
                  )}
                  <button type="button" onClick={() => removeListing(inspectItem.id)} className="inline-flex items-center gap-1 rounded-xl bg-rose-500 py-2.5 px-4 font-bold text-white">
                    <Trash2 className="w-3.5 h-3.5" /> {tr('Delete Item', 'Supprimer', 'حذف')}
                  </button>
                </div>
              </form>
            </div>
          );
        })()}
      </SlideOverDrawer>

      <KycAuditModal
        userProfile={auditUser}
        onClose={() => setAuditUser(null)}
        onDecision={handleKycDecision}
        busy={kycBusy}
      />

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {resetPasswordTarget && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => !sendingResetUserId && setResetPasswordTarget(null)}
                className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 12 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md rounded-3xl border border-sky-500/35 bg-white dark:bg-[#12151E] shadow-2xl p-6 space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-display font-extrabold text-lg text-slate-900 dark:text-white">
                        {tr('Send Password Reset Link?', 'Envoyer un lien de réinitialisation ?', 'إرسال رابط إعادة تعيين كلمة المرور؟')}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {tr(
                          'Send a secure password recovery link to',
                          'Envoyer un lien sécurisé de réinitialisation de mot de passe à',
                          'إرسال رابط استعادة كلمة المرور الآمن إلى'
                        )}{' '}
                        <span dir="ltr" className="font-mono font-bold text-slate-900 dark:text-white">
                          {resetPasswordTarget.email}
                        </span>
                        {tr('?', ' ?', '؟')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={Boolean(sendingResetUserId)}
                      onClick={handleConfirmSendPasswordReset}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-loop-gradient py-2.5 px-4 text-xs font-bold text-white shadow-glow disabled:opacity-50"
                    >
                      {sendingResetUserId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                      {sendingResetUserId
                        ? tr('Sending...', 'Envoi...', 'جاري الإرسال...')
                        : tr('Send Reset Link', 'Envoyer le lien', 'إرسال الرابط')}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(sendingResetUserId)}
                      onClick={() => setResetPasswordTarget(null)}
                      className="rounded-xl glass-pill px-4 py-2.5 text-xs font-semibold"
                    >
                      {tr('Cancel', 'Annuler', 'إلغاء')}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

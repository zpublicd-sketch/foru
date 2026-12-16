import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchPublicProfilesMap, isSupabaseConfigured, supabase } from '../lib/supabase';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { formatNotificationDisplay } from '../utils/notificationHelpers';

const SYNC_EVENT = 'loopa:notifications-sync';

export function useNotifications(userId, scope = 'default') {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const { addToast } = useToast();
  const { tr } = useLanguage();
  const { isAdmin } = useAuth();
  const instanceIdRef = useRef(Math.random().toString(36).slice(2, 8));

  const fetchNotifications = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || !userId) {
      setNotifications([]);
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from('notifications')
      .select('id, user_id, title, body, message, type, link, action_url, payload, is_read, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30);
    setNotifications(data || []);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    fetchNotifications();
    if (!isSupabaseConfigured || !supabase || !userId) return undefined;

    const channel = supabase
      .channel(`notifications-${scope}-${userId}-${instanceIdRef.current}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        async (payload) => {
          let row = payload.new;
          // Ensure sender profile metadata is populated for incoming chat notifications
          if (row?.type === 'chat' && row?.payload?.sender_id && !row?.payload?.sender_name) {
            const profMap = await fetchPublicProfilesMap([row.payload.sender_id]);
            const prof = profMap[row.payload.sender_id];
            if (prof) {
              row = {
                ...row,
                payload: {
                  ...row.payload,
                  sender_name: prof.full_name || prof.business_name || row.payload.sender_name,
                  sender_avatar_url: prof.avatar_url || row.payload.sender_avatar_url || '',
                },
              };
            }
          }

          setNotifications((prev) =>
            prev.some((n) => n.id === row.id) ? prev : [row, ...prev]
          );
          if (scope === 'navbar') {
            const formatted = formatNotificationDisplay(row, tr, { isAdmin });
            const hasAvatar = Boolean(formatted.isChat || (formatted.isReview && formatted.senderName));
            addToast({
              title: formatted.title,
              description: formatted.body,
              type: 'realtime',
              avatarUrl: hasAvatar ? formatted.senderAvatarUrl : '',
              avatarName: hasAvatar ? formatted.senderName : '',
              onClick: () => {
                window.dispatchEvent(new CustomEvent('loopa:navigate', { detail: formatted.targetUrl }));
                if (isAdmin && formatted.isChat) {
                  window.dispatchEvent(
                    new CustomEvent('loopa:open-admin-chat', {
                      detail: {
                        userId: formatted.senderId,
                        conversationId: formatted.conversationId,
                      },
                    })
                  );
                }
              },
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (payload) => {
          setNotifications((prev) =>
            prev.map((n) => (n.id === payload.new.id ? { ...n, ...payload.new } : n))
          );
        }
      )
      .subscribe();

    const onLocalSync = (e) => {
      if (e.detail?.all) {
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      } else if (e.detail?.clearedAll) {
        setNotifications([]);
      } else if (e.detail?.deletedId) {
        setNotifications((prev) => prev.filter((n) => n.id !== e.detail.deletedId));
      } else if (e.detail?.id) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === e.detail.id ? { ...n, is_read: true } : n))
        );
      } else if (e.detail?.conversationId || e.detail?.senderId) {
        setNotifications((prev) =>
          prev.map((n) => {
            if (n.type !== 'chat') return n;
            const p = n.payload || {};
            if (
              (e.detail.conversationId && p.conversation_id === e.detail.conversationId) ||
              (e.detail.senderId && p.sender_id === e.detail.senderId)
            ) {
              return { ...n, is_read: true };
            }
            return n;
          })
        );
      } else {
        fetchNotifications();
      }
    };
    window.addEventListener(SYNC_EVENT, onLocalSync);

    return () => {
      window.removeEventListener(SYNC_EVENT, onLocalSync);
      supabase.removeChannel(channel);
    };
  }, [userId, scope, fetchNotifications, addToast, tr, isAdmin]);

  const markAllRead = useCallback(async () => {
    if (!supabase || !userId) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { all: true } }));
    await supabase.from('notifications').update({ is_read: true }).eq('user_id', userId).eq('is_read', false);
  }, [userId]);

  const markOneRead = useCallback(
    async (notifId) => {
      if (!supabase || !userId || !notifId) return;
      setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, is_read: true } : n)));
      window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { id: notifId } }));
      await supabase.from('notifications').update({ is_read: true }).eq('id', notifId).eq('user_id', userId);
    },
    [userId]
  );

  const dismissNotification = useCallback(
    async (notifId) => {
      if (!supabase || !userId || !notifId) return;
      setNotifications((prev) => prev.filter((n) => n.id !== notifId));
      window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { deletedId: notifId } }));
      await supabase.from('notifications').delete().eq('id', notifId).eq('user_id', userId);
    },
    [userId]
  );

  const clearAllNotifications = useCallback(async () => {
    if (!supabase || !userId) return;
    setNotifications([]);
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { clearedAll: true } }));
    await supabase.from('notifications').delete().eq('user_id', userId);
  }, [userId]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  return useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      markAllRead,
      markOneRead,
      dismissNotification,
      clearAllNotifications,
      refetch: fetchNotifications,
    }),
    [
      notifications,
      unreadCount,
      loading,
      markAllRead,
      markOneRead,
      dismissNotification,
      clearAllNotifications,
      fetchNotifications,
    ]
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { useToast } from '../context/ToastContext';

const SYNC_EVENT = 'loopa:notifications-sync';

export function useNotifications(userId, scope = 'default') {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const { addToast } = useToast();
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
        (payload) => {
          setNotifications((prev) =>
            prev.some((n) => n.id === payload.new.id) ? prev : [payload.new, ...prev]
          );
          if (scope === 'navbar') {
            addToast({
              title: payload.new.title,
              description: payload.new.message || payload.new.body,
              type: 'realtime',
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
      } else if (e.detail?.id) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === e.detail.id ? { ...n, is_read: true } : n))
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
  }, [userId, scope, fetchNotifications, addToast]);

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

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  return useMemo(
    () => ({ notifications, unreadCount, loading, markAllRead, markOneRead, refetch: fetchNotifications }),
    [notifications, unreadCount, loading, markAllRead, markOneRead, fetchNotifications]
  );
}

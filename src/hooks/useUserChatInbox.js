import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchPublicProfilesMap, isSupabaseConfigured, supabase } from '../lib/supabase';

const USER_INBOX_SYNC_EVENT = 'loopa:user-inbox-sync';

function sortThreadsDesc(list) {
  return [...list].sort((a, b) => {
    const aTs = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
    const bTs = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
    return bTs - aTs;
  });
}

export function useUserChatInbox(userId, scope = 'default') {
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const instanceIdRef = useRef(Math.random().toString(36).slice(2, 8));

  const fetchInbox = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || !userId) {
      setThreads([]);
      setLoading(false);
      return;
    }

    const { data, error } = await supabase.rpc('get_user_chat_inbox');
    if (!error && Array.isArray(data)) {
      const otherIds = data.map((row) => row.other_user_id).filter(Boolean);
      const profilesMap = await fetchPublicProfilesMap(otherIds);

      const enriched = data.map((row) => ({
        id: row.conversation_id,
        conversation_id: row.conversation_id,
        kind: row.kind,
        booking_id: row.booking_id,
        is_admin_thread: Boolean(row.is_admin_thread),
        other_user_id: row.other_user_id,
        last_message_content: row.last_message_content || '',
        last_message_sender_id: row.last_message_sender_id || null,
        last_message_at: row.last_message_at || null,
        unread_count: Number(row.unread_count || 0),
        otherUser: profilesMap[row.other_user_id] || {
          id: row.other_user_id,
          role: row.is_admin_thread ? 'admin' : 'user',
        },
      }));

      setThreads(sortThreadsDesc(enriched));
      setLoading(false);
      return;
    }

    // Fallback if get_user_chat_inbox RPC is not yet available
    const { data: convRows } = await supabase
      .from('conversations')
      .select('*')
      .or(`participant_a.eq.${userId},participant_b.eq.${userId}`)
      .order('last_message_at', { ascending: false });

    const list = Array.isArray(convRows) ? convRows : [];
    const otherIds = list.map((c) => (c.participant_a === userId ? c.participant_b : c.participant_a));
    const profilesMap = await fetchPublicProfilesMap(otherIds);
    const fallbackThreads = list.map((c) => {
      const otherId = c.participant_a === userId ? c.participant_b : c.participant_a;
      return {
        ...c,
        conversation_id: c.id,
        other_user_id: otherId,
        last_message_content: c.last_message_content || '',
        last_message_sender_id: c.last_message_sender_id || null,
        unread_count: 0,
        otherUser: profilesMap[otherId] || { id: otherId, role: c.is_admin_thread ? 'admin' : 'user' },
      };
    });

    setThreads(sortThreadsDesc(fallbackThreads));
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    fetchInbox();
    if (!isSupabaseConfigured || !supabase || !userId) return undefined;

    const channel = supabase
      .channel(`user-inbox-${scope}-${userId}-${instanceIdRef.current}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const incoming = payload.new;
          if (!incoming || incoming.is_blocked) return;
          if (incoming.sender_id !== userId && incoming.receiver_id !== userId) return;

          const isIncomingForMe = incoming.receiver_id === userId && incoming.sender_id !== userId;
          let matched = false;

          setThreads((prev) => {
            const idx = prev.findIndex((t) => t.id === incoming.conversation_id);
            if (idx === -1) return prev;
            matched = true;
            const target = prev[idx];
            const updated = {
              ...target,
              last_message_content: incoming.content || '',
              last_message_sender_id: incoming.sender_id,
              last_message_at: incoming.created_at || new Date().toISOString(),
              unread_count: isIncomingForMe
                ? Number(target.unread_count || 0) + 1
                : Number(target.unread_count || 0),
            };
            const next = [...prev];
            next[idx] = updated;
            return sortThreadsDesc(next);
          });

          if (!matched) {
            fetchInbox();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages' },
        (payload) => {
          const updated = payload.new;
          if (!updated || (updated.sender_id !== userId && updated.receiver_id !== userId)) return;
          if (updated.user_is_read) {
            fetchInbox();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversations' },
        () => {
          fetchInbox();
        }
      )
      .subscribe();

    const onLocalSync = (e) => {
      if (e.detail?.conversationId) {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === e.detail.conversationId ? { ...t, unread_count: 0 } : t
          )
        );
      } else {
        fetchInbox();
      }
    };
    window.addEventListener(USER_INBOX_SYNC_EVENT, onLocalSync);

    return () => {
      window.removeEventListener(USER_INBOX_SYNC_EVENT, onLocalSync);
      supabase.removeChannel(channel);
    };
  }, [userId, scope, fetchInbox]);

  const markConversationRead = useCallback(
    async (conversationId) => {
      if (!supabase || !userId || !conversationId) return;

      setThreads((prev) =>
        prev.map((t) => (t.id === conversationId ? { ...t, unread_count: 0 } : t))
      );
      window.dispatchEvent(
        new CustomEvent(USER_INBOX_SYNC_EVENT, { detail: { conversationId } })
      );
      window.dispatchEvent(
        new CustomEvent('loopa:notifications-sync', { detail: { conversationId } })
      );

      await supabase.rpc('user_mark_conversation_read', {
        p_conversation_id: conversationId,
      });
    },
    [userId]
  );

  const totalUnread = useMemo(
    () => threads.reduce((sum, t) => sum + Number(t.unread_count || 0), 0),
    [threads]
  );

  return useMemo(
    () => ({ threads, totalUnread, loading, markConversationRead, refetch: fetchInbox }),
    [threads, totalUnread, loading, markConversationRead, fetchInbox]
  );
}

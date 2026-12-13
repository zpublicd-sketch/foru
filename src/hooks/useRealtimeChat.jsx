import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchPublicProfilesMap, isSupabaseConfigured, supabase } from '../lib/supabase';

/**
 * Real-time chat hook supporting booking-linked and direct/Admin conversations.
 * Enforces strict Admin privacy: read receipts ("Seen ✓✓") are disabled on Admin threads
 * and whenever the viewer is an Admin.
 */
export function useRealtimeChat({
  bookingId = null,
  conversationId = null,
  currentUserId = null,
  isAdminThread = false,
  viewerIsAdmin = false,
} = {}) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const instanceIdRef = useRef(Math.random().toString(36).slice(2, 8));

  const threadKey = conversationId ? `conv-${conversationId}` : bookingId ? `book-${bookingId}` : '';

  const markAsRead = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || !currentUserId) return;
    // STRICT ADMIN PRIVACY RULE: Admins never emit read receipts, and Admin threads never mark messages as read
    if (viewerIsAdmin || isAdminThread) return;
    if (!conversationId && !bookingId) return;

    await supabase.rpc('mark_messages_read', {
      p_booking_id: bookingId || null,
      p_conversation_id: conversationId || null,
    });
  }, [currentUserId, viewerIsAdmin, isAdminThread, conversationId, bookingId]);

  const enrichMessages = useCallback(async (rows) => {
    const list = rows || [];
    const senderIds = [...new Set(list.map((m) => m.sender_id).filter(Boolean))];
    const profilesMap = await fetchPublicProfilesMap(senderIds);
    return list.map((m) => ({
      ...m,
      sender: profilesMap[m.sender_id] || m.sender || null,
    }));
  }, []);

  const fetchMessages = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || (!bookingId && !conversationId)) {
      setMessages([]);
      setLoading(false);
      return;
    }

    let query = supabase
      .from('messages')
      .select('*')
      .order('created_at', { ascending: true });

    if (conversationId) {
      query = query.eq('conversation_id', conversationId);
    } else {
      query = query.eq('booking_id', bookingId);
    }

    const { data } = await query;
    const enriched = await enrichMessages(data || []);
    setMessages(enriched);
    setLoading(false);

    if (!viewerIsAdmin && !isAdminThread && currentUserId) {
      const hasUnreadFromOther = enriched.some(
        (m) => m.receiver_id === currentUserId && !m.is_read && !m.is_admin_message
      );
      if (hasUnreadFromOther) {
        markAsRead();
      }
    }
  }, [bookingId, conversationId, currentUserId, viewerIsAdmin, isAdminThread, enrichMessages, markAsRead]);

  useEffect(() => {
    fetchMessages();
    if (!isSupabaseConfigured || !supabase || (!bookingId && !conversationId)) return undefined;

    const filterCol = conversationId ? `conversation_id=eq.${conversationId}` : `booking_id=eq.${bookingId}`;

    const channel = supabase
      .channel(`chat-${threadKey}-${instanceIdRef.current}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: filterCol },
        async (payload) => {
          const incoming = payload.new;
          const [enriched] = await enrichMessages([incoming]);
          setMessages((prev) => {
            if (prev.some((m) => m.id === enriched.id)) return prev;
            return [...prev, enriched];
          });
          if (
            !viewerIsAdmin &&
            !isAdminThread &&
            currentUserId &&
            incoming.receiver_id === currentUserId &&
            !incoming.is_admin_message
          ) {
            markAsRead();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages', filter: filterCol },
        (payload) => {
          const updated = payload.new;
          setMessages((prev) =>
            prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [bookingId, conversationId, threadKey, currentUserId, viewerIsAdmin, isAdminThread, fetchMessages, enrichMessages, markAsRead]);

  const sendMessage = useCallback(
    async ({ senderId, receiverId, content, messageType = 'text', attachmentUrl = '' }) => {
      if (!supabase || (!bookingId && !conversationId) || !content.trim()) {
        return { error: { message: 'Cannot send empty message' } };
      }

      const payload = {
        sender_id: senderId,
        receiver_id: receiverId,
        content: content.trim(),
        message_type: isAdminThread ? 'admin' : messageType,
        attachment_url: attachmentUrl || '',
        is_admin_message: Boolean(isAdminThread),
        ...(bookingId ? { booking_id: bookingId } : {}),
        ...(conversationId ? { conversation_id: conversationId } : {}),
      };

      const { data, error } = await supabase.from('messages').insert(payload).select('*').single();
      if (!error && data) {
        const [enriched] = await enrichMessages([data]);
        setMessages((prev) => (prev.some((m) => m.id === enriched.id) ? prev : [...prev, enriched]));
      }
      return { error, data };
    },
    [bookingId, conversationId, isAdminThread, enrichMessages]
  );

  return { messages, loading, sendMessage, markAsRead, refetch: fetchMessages };
}

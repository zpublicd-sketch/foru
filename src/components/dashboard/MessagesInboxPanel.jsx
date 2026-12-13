import React, { useCallback, useEffect, useState } from 'react';
import { MessageSquare, ShieldCheck } from 'lucide-react';
import { fetchPublicProfilesMap, supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { SpotlightCard } from '../ui/SpotlightCard';
import { DirectChatBox } from '../chat/DirectChatBox';

export function MessagesInboxPanel({ bookings = [] }) {
  const { user } = useAuth();
  const { tr } = useLanguage();
  const [conversations, setConversations] = useState([]);
  const [selectedConvId, setSelectedConvId] = useState('');
  const [loading, setLoading] = useState(true);

  const loadConversations = useCallback(async () => {
    if (!supabase || !user?.id) {
      setConversations([]);
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('conversations')
      .select('*')
      .or(`participant_a.eq.${user.id},participant_b.eq.${user.id}`)
      .order('last_message_at', { ascending: false });

    if (error || !Array.isArray(data)) {
      setLoading(false);
      return;
    }

    const otherIds = data.map((c) => (c.participant_a === user.id ? c.participant_b : c.participant_a));
    const profilesMap = await fetchPublicProfilesMap(otherIds);

    const enriched = data.map((c) => {
      const otherId = c.participant_a === user.id ? c.participant_b : c.participant_a;
      const relatedBooking = c.booking_id ? bookings.find((b) => b.id === c.booking_id) : null;
      return {
        ...c,
        otherUser: profilesMap[otherId] || { id: otherId, role: c.is_admin_thread ? 'admin' : 'user' },
        relatedBooking,
      };
    });

    setConversations(enriched);
    setSelectedConvId((prev) => (prev && enriched.some((c) => c.id === prev) ? prev : enriched[0]?.id || ''));
    setLoading(false);
  }, [user?.id, bookings]);

  useEffect(() => {
    loadConversations();
    if (!supabase || !user?.id) return undefined;

    const subId = Math.random().toString(36).slice(2, 8);
    const channel = supabase
      .channel(`inbox-convs-${user.id}-${subId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, loadConversations)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, loadConversations]);

  const activeConv = conversations.find((c) => c.id === selectedConvId) || conversations[0] || null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Threads List */}
      <SpotlightCard className="lg:col-span-4" innerClassName="p-4 space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#E84393]" />
            {tr('Conversations', 'Messages', 'المحادثات')} ({conversations.length})
          </h2>
        </div>

        {loading ? (
          <p className="text-xs text-slate-400 py-8 text-center">{tr('Loading...', 'Chargement...', 'جاري التحميل...')}</p>
        ) : conversations.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
            {tr(
              'No messages yet. Booking chats and official LOOPA Admin conversations appear here live.',
              'Aucun message pour l’instant. Vos discussions de location et messages Admin apparaîtront ici.',
              'لا توجد محادثات بعد. ستظهر محادثات الحجز ورسائل إدارة LOOPA هنا مباشرة.'
            )}
          </p>
        ) : (
          <div className="space-y-2 max-h-[480px] overflow-y-auto pe-1">
            {conversations.map((conv) => {
              const selected = activeConv?.id === conv.id;
              const isSupport = conv.is_admin_thread || conv.otherUser?.role === 'admin';
              const displayName = isSupport
                ? tr('LOOPA Admin & Support', 'Administration LOOPA', 'إدارة ودعم LOOPA')
                : conv.otherUser?.business_name || conv.otherUser?.full_name || tr('LOOPA Member', 'Membre LOOPA', 'عضو LOOPA');

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedConvId(conv.id)}
                  className={`w-full rounded-2xl p-3 text-start border transition-colors flex items-center gap-3 ${
                    selected
                      ? 'border-[#E84393] bg-[#E84393]/10'
                      : 'border-slate-200/70 dark:border-white/10 hover:bg-slate-100/70 dark:hover:bg-white/5'
                  }`}
                >
                  {conv.otherUser?.avatar_url ? (
                    <img
                      src={conv.otherUser.avatar_url}
                      alt={displayName}
                      className="w-10 h-10 rounded-full object-cover shrink-0 border border-white/15"
                    />
                  ) : (
                    <span className="w-10 h-10 rounded-full bg-loop-gradient text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
                      {displayName[0]?.toUpperCase() || 'L'}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-xs text-slate-900 dark:text-white truncate">{displayName}</p>
                      {isSupport && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-[#E84393]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#E84393] shrink-0">
                          <ShieldCheck className="w-2.5 h-2.5" /> {tr('Official', 'Officiel', 'رسمي')}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                      {conv.relatedBooking
                        ? `${conv.relatedBooking.booking_code} • ${conv.relatedBooking.item?.title || ''}`
                        : isSupport
                          ? tr('Trust & Safety Channel', 'Canal Confiance & Support', 'قناة الدعم والأمان')
                          : tr('Direct Rental Chat', 'Discussion Directe', 'محادثة مباشرة')}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </SpotlightCard>

      {/* Active Chat Panel */}
      <SpotlightCard className="lg:col-span-8" innerClassName="p-5 sm:p-6">
        {activeConv ? (
          <DirectChatBox
            conversationId={activeConv.id}
            bookingId={activeConv.booking_id || null}
            otherUser={activeConv.otherUser}
            isAdminThread={Boolean(activeConv.is_admin_thread || activeConv.otherUser?.role === 'admin')}
            heightClass="h-[480px]"
            headerSubtitle={
              activeConv.relatedBooking
                ? `${activeConv.relatedBooking.booking_code} • ${activeConv.relatedBooking.item?.title || ''}`
                : ''
            }
          />
        ) : (
          <div className="h-[480px] flex items-center justify-center text-xs text-slate-400">
            {tr('Select a conversation to view live messages.', 'Sélectionnez une discussion.', 'اختر محادثة لعرض الرسائل.')}
          </div>
        )}
      </SpotlightCard>
    </div>
  );
}

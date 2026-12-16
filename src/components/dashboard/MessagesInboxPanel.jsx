import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessageSquare, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useUserChatInbox } from '../../hooks/useUserChatInbox';
import { formatChatPreviewText, formatShortRelativeTime } from '../../utils/notificationHelpers';
import { SpotlightCard } from '../ui/SpotlightCard';
import { DirectChatBox } from '../chat/DirectChatBox';
import { UserAvatar } from '../ui/UserAvatar';

export function MessagesInboxPanel({ bookings = [] }) {
  const { user } = useAuth();
  const { lang, tr } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const { threads, totalUnread, loading, markConversationRead } = useUserChatInbox(user?.id, 'inbox');
  const [selectedConvId, setSelectedConvId] = useState('');
  const handledConvParamRef = useRef('');

  const conversations = useMemo(
    () =>
      threads.map((c) => ({
        ...c,
        relatedBooking: c.booking_id ? bookings.find((b) => b.id === c.booking_id) : null,
      })),
    [threads, bookings]
  );

  const openConversation = useCallback(
    async (conv) => {
      if (!conv?.id) return;
      setSelectedConvId(conv.id);
      if (conv.unread_count > 0) {
        await markConversationRead(conv.id);
      }
      if (!conv.is_admin_thread && conv.otherUser?.role !== 'admin' && supabase) {
        await supabase.rpc('mark_messages_read', {
          p_booking_id: conv.booking_id || null,
          p_conversation_id: conv.id,
        });
      }
    },
    [markConversationRead]
  );

  // Respect ?conv=<id> deep-links from notification clicks
  const convParam = searchParams.get('conv') || '';
  useEffect(() => {
    if (!convParam || handledConvParamRef.current === convParam) return;
    const match = conversations.find((c) => c.id === convParam);
    if (match) {
      handledConvParamRef.current = convParam;
      openConversation(match);
      setSearchParams({ tab: 'messages' }, { replace: true });
    }
  }, [convParam, conversations, openConversation, setSearchParams]);

  // Auto-select first thread only when there are no unread threads waiting for user click
  useEffect(() => {
    if (loading || conversations.length === 0 || convParam) return;
    setSelectedConvId((prev) => {
      if (prev && conversations.some((c) => c.id === prev)) return prev;
      return totalUnread > 0 ? '' : conversations[0]?.id || '';
    });
  }, [loading, conversations, totalUnread, convParam]);

  const activeConv = conversations.find((c) => c.id === selectedConvId) || null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Threads List */}
      <SpotlightCard className="lg:col-span-4" innerClassName="p-4 space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#E84393]" />
            {tr('Conversations', 'Messages', 'المحادثات')} ({conversations.length})
          </h2>
          {totalUnread > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E84393]/15 px-2 py-0.5 text-[10px] font-mono font-bold text-[#E84393]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#E84393] animate-pulse" />
              {totalUnread} {tr('unread', 'non lu(s)', 'غير مقروء')}
            </span>
          )}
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
              const hasUnread = Number(conv.unread_count || 0) > 0;
              const isSupport = conv.is_admin_thread || conv.otherUser?.role === 'admin';
              const displayName = isSupport
                ? tr('LOOPA Admin & Support', 'Administration LOOPA', 'إدارة ودعم LOOPA')
                : conv.otherUser?.business_name || conv.otherUser?.full_name || tr('LOOPA Member', 'Membre LOOPA', 'عضو LOOPA');

              const previewBody = formatChatPreviewText(conv.last_message_content, tr);
              const sentByMe = conv.last_message_sender_id && conv.last_message_sender_id === user?.id;
              const fallbackSubtitle = conv.relatedBooking
                ? `${conv.relatedBooking.booking_code} • ${conv.relatedBooking.item?.title || ''}`
                : isSupport
                  ? tr('Trust & Safety Channel', 'Canal Confiance & Support', 'قناة الدعم والأمان')
                  : tr('Direct Rental Chat', 'Discussion Directe', 'محادثة مباشرة');
              const previewLine = previewBody
                ? sentByMe
                  ? `${tr('You:', 'Vous :', 'أنت:')} ${previewBody}`
                  : previewBody
                : fallbackSubtitle;
              const relTime = formatShortRelativeTime(conv.last_message_at, lang, tr);

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => openConversation(conv)}
                  className={`w-full rounded-2xl p-3 text-start border transition-colors flex items-center gap-3 ${
                    selected
                      ? 'border-[#E84393] bg-[#E84393]/10'
                      : hasUnread
                        ? 'border-[#E84393]/45 bg-[#E84393]/[0.07] hover:bg-[#E84393]/10'
                        : 'border-slate-200/70 dark:border-white/10 hover:bg-slate-100/70 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="relative shrink-0">
                    <UserAvatar
                      src={conv.otherUser?.avatar_url}
                      name={displayName}
                      sizeClass="w-10 h-10"
                      textClass="font-bold text-xs"
                    />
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
                        {hasUnread ? (
                          <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#E84393] text-[10px] font-mono font-bold text-white inline-flex items-center justify-center">
                            {conv.unread_count > 99 ? '99+' : conv.unread_count}
                          </span>
                        ) : (
                          isSupport && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#E84393]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#E84393] shrink-0">
                              <ShieldCheck className="w-2.5 h-2.5" /> {tr('Official', 'Officiel', 'رسمي')}
                            </span>
                          )
                        )}
                      </div>
                    </div>
                    <p
                      className={`text-[11px] truncate mt-0.5 ${
                        hasUnread
                          ? 'font-semibold text-slate-800 dark:text-slate-100'
                          : previewBody
                            ? 'text-slate-500 dark:text-slate-400'
                            : 'font-mono text-slate-400'
                      }`}
                    >
                      {previewLine}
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
          <div
            onClick={() => {
              if ((activeConv.unread_count || 0) > 0) {
                openConversation(activeConv);
              }
            }}
            onFocusCapture={() => {
              if ((activeConv.unread_count || 0) > 0) {
                openConversation(activeConv);
              }
            }}
          >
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
          </div>
        ) : (
          <div className="h-[480px] flex flex-col items-center justify-center text-center text-xs text-slate-400 gap-2">
            <MessageSquare className="w-8 h-8 opacity-40" />
            <p>{tr('Select a conversation on the left to view live messages.', 'Sélectionnez une discussion à gauche.', 'اختر محادثة من القائمة لعرض الرسائل المباشرة.')}</p>
          </div>
        )}
      </SpotlightCard>
    </div>
  );
}

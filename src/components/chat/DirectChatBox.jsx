import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, CheckCheck, EyeOff, Loader2, MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { useRealtimeChat } from '../../hooks/useRealtimeChat';
import { uploadToBucket } from '../../lib/supabase';

/**
 * Reusable Realtime chat window supporting both User-to-User chats (with Delivered ✓ / Seen ✓✓)
 * and Admin-to-User chats (Stealth Read Mode — read receipts strictly hidden/disabled).
 */
export function DirectChatBox({
  conversationId = null,
  bookingId = null,
  otherUser = null,
  isAdminThread = false,
  heightClass = 'h-[480px]',
  headerSubtitle = '',
}) {
  const { user, isAdmin } = useAuth();
  const { tr } = useLanguage();
  const { addToast } = useToast();

  const { messages, loading, sendMessage } = useRealtimeChat({
    bookingId,
    conversationId,
    currentUserId: user?.id,
    isAdminThread: Boolean(isAdminThread || isAdmin || otherUser?.role === 'admin'),
    viewerIsAdmin: Boolean(isAdmin),
  });

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const scrollRef = useRef(null);

  const effectiveAdminPrivacy = Boolean(isAdminThread || isAdmin || otherUser?.role === 'admin');
  const otherDisplayName =
    otherUser?.role === 'admin'
      ? tr('LOOPA Trust & Support', 'Support LOOPA', 'دعم وإدارة LOOPA')
      : otherUser?.business_name || otherUser?.full_name || otherUser?.email || tr('LOOPA Member', 'Membre LOOPA', 'عضو LOOPA');

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!user?.id || !otherUser?.id || !text.trim() || sending) return;
    setSending(true);
    const { error } = await sendMessage({
      senderId: user.id,
      receiverId: otherUser.id,
      content: text.trim(),
    });
    setSending(false);
    if (error) {
      addToast({ title: tr('Message failed', 'Échec d’envoi', 'فشل إرسال الرسالة'), description: error.message, type: 'error' });
      return;
    }
    setText('');
  };

  const handleUploadImage = async (e) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file || !user?.id || !otherUser?.id || uploadingImg) return;
    setUploadingImg(true);
    try {
      const url = await uploadToBucket('chat-attachments', file, conversationId || bookingId || user.id);
      const { error } = await sendMessage({
        senderId: user.id,
        receiverId: otherUser.id,
        content: `[IMG]${url}`,
        attachmentUrl: url,
      });
      if (error) throw error;
    } catch (err) {
      addToast({ title: tr('Upload failed', 'Échec de l’envoi', 'فشل الرفع'), description: err.message, type: 'error' });
    } finally {
      setUploadingImg(false);
      inputEl.value = '';
    }
  };

  return (
    <div className={`flex flex-col ${heightClass}`}>
      {/* Chat Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          {otherUser?.avatar_url ? (
            <img
              src={otherUser.avatar_url}
              alt={otherDisplayName}
              className="w-9 h-9 rounded-full object-cover shrink-0 border border-white/15"
            />
          ) : (
            <span className="w-9 h-9 rounded-full bg-loop-gradient text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
              {otherDisplayName[0]?.toUpperCase() || 'L'}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                {otherDisplayName}
              </h4>
              {otherUser?.role === 'admin' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E84393]/15 px-2 py-0.5 text-[10px] font-bold text-[#E84393]">
                  <ShieldCheck className="w-3 h-3" /> {tr('Admin', 'Admin', 'إدارة')}
                </span>
              )}
            </div>
            {headerSubtitle && (
              <p className="text-[11px] font-mono text-slate-400 truncate">{headerSubtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[10px] font-mono font-bold text-amber-400">
              <EyeOff className="w-3 h-3" />
              {tr('Stealth Read Mode', 'Mode Discret (Sans Vu)', 'وضع القراءة الخفي')}
            </span>
          )}
          <span className="text-[10px] font-mono text-emerald-400">● {tr('Live', 'En direct', 'مباشر')}</span>
        </div>
      </div>

      {/* Messages Feed */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain py-4 space-y-3 pe-1">
        {loading ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-400 gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#E84393]" />
            {tr('Loading messages...', 'Chargement...', 'جاري تحميل المحادثة...')}
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-400 px-6 gap-2">
            <MessageSquare className="w-7 h-7 opacity-40" />
            <p>
              {effectiveAdminPrivacy
                ? tr(
                    'Official LOOPA Admin & Trust conversation. Messages are live and encrypted.',
                    'Conversation officielle Administration & Confiance LOOPA.',
                    'محادثة رسمية مع إدارة LOOPA.'
                  )
                : tr(
                    'Start your conversation to coordinate pickup, condition, or delivery.',
                    'Démarrez la discussion pour coordonner la remise ou la livraison.',
                    'ابدأ المحادثة لتنسيق التسليم أو التوصيل.'
                  )}
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const isMine = m.sender_id === user?.id;
            const imgSrc = m.attachment_url || (m.content?.startsWith('[IMG]') ? m.content.slice(5) : '');
            const timeStr = m.created_at
              ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '';
            // Strictly hide "Seen" status on ALL Admin threads or messages involving an Admin
            const showReadReceipt = isMine && !effectiveAdminPrivacy && !m.is_admin_message && m.message_type !== 'otp_event';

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
                  {imgSrc ? (
                    <a
                      href={imgSrc}
                      target="_blank"
                      rel="noreferrer"
                      className="block overflow-hidden rounded-xl border border-white/15"
                    >
                      <img src={imgSrc} alt="Chat attachment" className="max-h-48 w-full object-cover" />
                    </a>
                  ) : (
                    <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  )}
                </div>

                <div className="mt-1 flex items-center gap-1.5 px-1 text-[10px] font-mono text-slate-400">
                  <span>{timeStr}</span>
                  {showReadReceipt && (
                    <span
                      className={`inline-flex items-center gap-0.5 font-semibold ${
                        m.is_read ? 'text-sky-400' : 'text-slate-400'
                      }`}
                    >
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

      {/* Composer */}
      <form onSubmit={handleSend} className="pt-3 border-t border-slate-200 dark:border-white/10 flex gap-2">
        <label
          title={tr('Attach photo (max 5 MB)', 'Joindre photo (max 5 Mo)', 'إرفاق صورة (حد أقصى 5 ميغابايت)')}
          className={`cursor-pointer inline-flex items-center justify-center rounded-xl bg-slate-100 dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-3 py-2 text-slate-500 hover:text-[#E84393] transition-colors ${
            uploadingImg ? 'opacity-50 pointer-events-none' : ''
          }`}
        >
          <Camera className="w-4 h-4" />
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            disabled={uploadingImg}
            onChange={handleUploadImage}
            className="hidden"
          />
        </label>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={tr('Write a message...', 'Écrire un message...', 'اكتب رسالتك...')}
          className="flex-1 rounded-xl bg-slate-100 dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-3.5 py-2 text-xs focus:outline-none focus:border-[#E84393]"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="rounded-xl bg-loop-gradient px-3.5 py-2 text-white disabled:opacity-50"
          aria-label={tr('Send message', 'Envoyer', 'إرسال')}
        >
          <Send className="w-4 h-4 rtl-flip" />
        </button>
      </form>
    </div>
  );
}

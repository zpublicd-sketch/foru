import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCheck,
  EyeOff,
  Loader2,
  MessageSquare,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { useRealtimeChat } from '../../hooks/useRealtimeChat';
import { uploadToBucket } from '../../lib/supabase';
import { UserAvatar } from '../ui/UserAvatar';

/**
 * Reusable Realtime chat window supporting both User-to-User chats (with Delivered ✓ / Seen ✓✓)
 * and Admin-to-User chats (Stealth Read Mode — read receipts strictly hidden/disabled).
 * Protected by the 3-Stage AI Moderation Gateway & persistent LOOPA Safety Banner.
 */
export function DirectChatBox({
  conversationId = null,
  bookingId = null,
  otherUser = null,
  isAdminThread = false,
  heightClass = 'h-[480px]',
  headerSubtitle = '',
}) {
  const { user, profile, isAdmin, refreshProfile } = useAuth();
  const { lang, tr } = useLanguage();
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
  const [blockedAlert, setBlockedAlert] = useState(null);
  const scrollRef = useRef(null);

  const effectiveAdminPrivacy = Boolean(isAdminThread || isAdmin || otherUser?.role === 'admin');
  const otherDisplayName =
    otherUser?.role === 'admin'
      ? tr('LOOPA Trust & Support', 'Support LOOPA', 'دعم وإدارة LOOPA')
      : otherUser?.business_name || otherUser?.full_name || otherUser?.email || tr('LOOPA Member', 'Membre LOOPA', 'عضو LOOPA');

  const isAccountSuspended =
    profile?.account_status === 'banned' ||
    (profile?.account_status === 'suspended' &&
      (!profile?.suspended_until || new Date(profile.suspended_until) > new Date()));

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!user?.id || !otherUser?.id || !text.trim() || sending || isAccountSuspended) return;
    setSending(true);
    setBlockedAlert(null);

    const { error, data, blocked } = await sendMessage({
      receiverId: otherUser.id,
      content: text.trim(),
    });
    setSending(false);

    if (error) {
      addToast({
        title: tr('Message failed', 'Échec d’envoi', 'فشل إرسال الرسالة'),
        description: error.message,
        type: 'error',
      });
      return;
    }

    if (blocked || data?.blocked) {
      const reasonMsg =
        lang === 'ar'
          ? data?.reason_ar || data?.reason_en || 'تمت إزالة الرسالة لحماية أمان المنصة.'
          : data?.reason_en || 'Message removed by LOOPA Trust & Safety.';

      const strikes = Number(data?.strikes || 0);
      const maxStrikes = Number(data?.max_strikes || 3);

      setBlockedAlert({
        reason: reasonMsg,
        violationType: data?.violation_type || 'off_platform_bypass',
        accountStatus: data?.account_status || '',
        strikes,
        maxStrikes,
        maskedRemoved: Boolean(data?.masked_removed),
      });

      if (data?.masked_removed) {
        setText('');
      }

      if (data?.account_status && ['suspended', 'banned'].includes(data.account_status)) {
        await refreshProfile?.();
      }
      return;
    }

    setText('');
  };

  const handleUploadImage = async (e) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file || !user?.id || !otherUser?.id || uploadingImg || isAccountSuspended) return;
    setUploadingImg(true);
    try {
      const url = await uploadToBucket('chat-attachments', file, conversationId || bookingId || user.id);
      const { error, data, blocked } = await sendMessage({
        receiverId: otherUser.id,
        content: `[IMG]${url}`,
        attachmentUrl: url,
      });
      if (error) throw error;
      if (blocked || data?.blocked) {
        setBlockedAlert({
          reason:
            lang === 'ar'
              ? data?.reason_ar || 'تم حظر المرفق.'
              : data?.reason_en || 'Attachment blocked by safety filter.',
          violationType: data?.violation_type || 'off_platform_bypass',
        });
      }
    } catch (err) {
      addToast({
        title: tr('Upload failed', 'Échec de l’envoi', 'فشل الرفع'),
        description: err.message,
        type: 'error',
      });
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
          <UserAvatar
            src={otherUser?.avatar_url}
            name={otherDisplayName}
            sizeClass="w-9 h-9"
            textClass="font-bold text-xs"
          />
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

      {/* Persistent LOOPA Safety Banner */}
      {!effectiveAdminPrivacy && (
        <div className="mt-2.5 rounded-2xl border border-amber-500/25 bg-gradient-to-r from-[#E84393]/10 via-amber-500/10 to-[#F97316]/10 px-3 py-2 flex items-start gap-2 text-[11px] text-slate-700 dark:text-slate-200">
          <ShieldAlert className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {tr(
              'For your Escrow protection, keep all conversations and payments on LOOPA. Sharing phone numbers, WhatsApp, or abusive language leads to automatic suspension.',
              'Pour la protection de votre séquestre, gardez tous les échanges et paiements sur LOOPA. Partager un numéro, WhatsApp ou des propos abusifs entraîne une suspension automatique.',
              'لحماية أموال الضمان (Escrow)، أبقِ جميع المحادثات والمدفوعات داخل LOOPA. مشاركة أرقام الهاتف أو واتساب أو استخدام ألفاظ مسيئة يؤدي إلى إيقاف الحساب تلقائياً.'
            )}
          </p>
        </div>
      )}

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
            const showReadReceipt =
              isMine && !effectiveAdminPrivacy && !m.is_admin_message && m.message_type !== 'otp_event';

            const isMaskedSafety =
              m.moderation_flag === 'masked_removed' ||
              String(m.content || '').startsWith('🛡️ Message removed by LOOPA AI Safety');

            if (isMaskedSafety) {
              return (
                <div key={m.id} className="flex justify-center">
                  <div className="max-w-[92%] rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-700 dark:text-amber-200 flex items-center gap-2">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="break-words">{m.content}</span>
                  </div>
                </div>
              );
            }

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

      {/* Inline Blocked Message Alert */}
      {blockedAlert && (
        <div
          role="alert"
          className="mb-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/15 backdrop-blur-md px-3.5 py-2.5 text-xs text-rose-200 flex items-start justify-between gap-2.5"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-rose-300">
                {blockedAlert.strikes > 0 && !['suspended', 'banned'].includes(blockedAlert.accountStatus)
                  ? tr(
                      `Message Removed — Warning ${Math.min(blockedAlert.strikes, blockedAlert.maxStrikes || 3)}/${blockedAlert.maxStrikes || 3} (Repeat violations suspend your account)`,
                      `Message supprimé — Avertissement ${Math.min(blockedAlert.strikes, blockedAlert.maxStrikes || 3)}/${blockedAlert.maxStrikes || 3} (Répétition = suspension)`,
                      `تمت إزالة الرسالة — تحذير ${Math.min(blockedAlert.strikes, blockedAlert.maxStrikes || 3)}/${blockedAlert.maxStrikes || 3} (تكرار المخالفة يؤدي لتعليق الحساب)`
                    )
                  : tr('Message Removed by LOOPA Safety Shield', 'Message supprimé par LOOPA Sécurité', 'تمت إزالة الرسالة بواسطة درع الأمان')}
              </p>
              <p className="text-[11px] leading-relaxed text-rose-200/90">{blockedAlert.reason}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBlockedAlert(null)}
            aria-label={tr('Dismiss', 'Fermer', 'إغلاق')}
            className="text-rose-300 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Composer */}
      <form onSubmit={handleSend} className="pt-3 border-t border-slate-200 dark:border-white/10 flex gap-2">
        <label
          title={tr('Attach photo (max 5 MB)', 'Joindre photo (max 5 Mo)', 'إرفاق صورة (حد أقصى 5 ميغابايت)')}
          className={`cursor-pointer inline-flex items-center justify-center rounded-xl bg-slate-100 dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-3 py-2 text-slate-500 hover:text-[#E84393] transition-colors ${
            uploadingImg || isAccountSuspended ? 'opacity-50 pointer-events-none' : ''
          }`}
        >
          <Camera className="w-4 h-4" />
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            disabled={uploadingImg || isAccountSuspended}
            onChange={handleUploadImage}
            className="hidden"
          />
        </label>
        <input
          type="text"
          value={text}
          disabled={isAccountSuspended}
          onChange={(e) => {
            setText(e.target.value);
            if (blockedAlert) setBlockedAlert(null);
          }}
          placeholder={
            isAccountSuspended
              ? tr('Chat disabled while account is suspended', 'Chat désactivé (compte suspendu)', 'المحادثة معطلة أثناء إيقاف الحساب')
              : tr('Write a message...', 'Écrire un message...', 'اكتب رسالتك...')
          }
          className="flex-1 rounded-xl bg-slate-100 dark:bg-[#090B10] border border-slate-200 dark:border-white/10 px-3.5 py-2 text-xs focus:outline-none focus:border-[#E84393] disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={sending || !text.trim() || isAccountSuspended}
          className="rounded-xl bg-loop-gradient px-3.5 py-2 text-white disabled:opacity-50 flex items-center justify-center"
          aria-label={tr('Send message', 'Envoyer', 'إرسال')}
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 rtl-flip" />}
        </button>
      </form>
    </div>
  );
}

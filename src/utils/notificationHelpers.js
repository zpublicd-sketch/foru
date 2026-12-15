/**
 * Shared notification formatting & routing helpers across Navbar, Bell, Toasts & Admin Dashboard.
 */

export function isAdminAlertNotification(n) {
  if (!n || n.is_read) return false;
  const target = String(n.action_url || n.link || '');
  return (
    ['kyc', 'dispute', 'chat', 'moderation'].includes(n.type) ||
    target.startsWith('/admin')
  );
}

export function extractChatSenderFallback(rawTitle = '') {
  const title = String(rawTitle || '').trim();
  const sentMatch = title.match(/^(.+?)\s+sent you a message$/i);
  if (sentMatch?.[1]) return sentMatch[1].trim();
  const newMsgMatch = title.match(/^New Message from\s+(.+)$/i);
  if (newMsgMatch?.[1]) return newMsgMatch[1].trim();
  return '';
}

export function formatNotificationDisplay(n, tr, { isAdmin = false } = {}) {
  const payload = (n && typeof n.payload === 'object' && n.payload) || {};
  const rawBody = n?.message || n?.body || '';

  if (n?.type === 'chat') {
    const senderId = String(payload.sender_id || '').trim();
    const conversationId = String(payload.conversation_id || '').trim();
    const senderAvatarUrl = String(payload.sender_avatar_url || '').trim();
    const isSenderAdmin =
      typeof payload.is_sender_admin === 'boolean'
        ? payload.is_sender_admin
        : !isAdmin && String(n?.title || '') === 'Message from LOOPA Support';

    const parsedFallbackName = extractChatSenderFallback(n?.title);
    const senderName = isSenderAdmin
      ? tr('LOOPA Support', 'Support LOOPA', 'دعم LOOPA')
      : String(payload.sender_name || parsedFallbackName || '').trim() ||
        tr('LOOPA Member', 'Membre LOOPA', 'عضو LOOPA');

    const title = isSenderAdmin
      ? tr('Message from LOOPA Support', 'Message du Support LOOPA', 'رسالة من دعم LOOPA')
      : tr(
          `${senderName} sent you a message`,
          `${senderName} vous a envoyé un message`,
          `أرسل لك ${senderName} رسالة`
        );

    const rawPreview = String(payload.message_preview || rawBody || '').trim();
    const body =
      rawPreview === 'Sent an image attachment' || rawPreview.startsWith('[IMG]')
        ? tr('Sent an image attachment', 'A envoyé une image', 'أرسل صورة مرفقة')
        : rawPreview;

    let targetUrl = n?.action_url || n?.link || (isAdmin ? '/admin?tab=chat' : '/dashboard?tab=messages');
    if (isAdmin && senderId) {
      targetUrl = `/admin?tab=chat&user=${encodeURIComponent(senderId)}${
        conversationId ? `&conv=${encodeURIComponent(conversationId)}` : ''
      }`;
    } else if (isAdmin && targetUrl === '/admin') {
      targetUrl = '/admin?tab=chat';
    }

    return {
      isChat: true,
      title,
      body,
      senderId,
      senderName,
      senderAvatarUrl,
      conversationId,
      isSenderAdmin,
      targetUrl,
    };
  }

  return {
    isChat: false,
    title: n?.title || '',
    body: rawBody,
    senderId: '',
    senderName: '',
    senderAvatarUrl: '',
    conversationId: '',
    isSenderAdmin: false,
    targetUrl: n?.action_url || n?.link || (isAdmin ? '/admin' : '/dashboard?tab=notifications'),
  };
}

export function formatChatPreviewText(content, tr) {
  const raw = String(content || '').trim();
  if (!raw) return '';
  if (raw.startsWith('[IMG]') || raw === 'Sent an image attachment') {
    return tr('Sent an image attachment', 'A envoyé une image', 'أرسل صورة مرفقة');
  }
  return raw;
}

export function formatShortRelativeTime(isoTimestamp, lang = 'en', tr) {
  if (!isoTimestamp) return '';
  const ts = new Date(isoTimestamp).getTime();
  if (Number.isNaN(ts)) return '';
  const diffMs = Math.max(0, Date.now() - ts);
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return tr('Now', 'Maint.', 'الآن');
  if (diffMins < 60) return tr(`${diffMins}m`, `${diffMins}m`, `${diffMins}د`);
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return tr(`${diffHours}h`, `${diffHours}h`, `${diffHours}س`);
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return tr(`${diffDays}d`, `${diffDays}j`, `${diffDays}ي`);
  try {
    return new Date(ts).toLocaleDateString(lang === 'ar' ? 'ar-MA' : lang === 'fr' ? 'fr-FR' : 'en-GB', {
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return '';
  }
}

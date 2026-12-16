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

  if (n?.type === 'review') {
    const linkStr = String(n?.link || '');
    const actionStr = String(n?.action_url || '');
    const reviewTarget =
      payload.review_target ||
      (linkStr.startsWith('/items/') || actionStr.startsWith('/items/') ? 'item' : 'profile');
    const ratingMatch = String(n?.title || '').match(/(\d)\s*★/);
    const rating = Number(payload.rating || ratingMatch?.[1] || 5);
    const reviewerName = String(payload.reviewer_name || '').trim();
    const reviewerAvatarUrl = String(payload.reviewer_avatar_url || '').trim();
    const itemTitle = String(payload.item_title || '').trim();
    const comment = String(payload.comment || rawBody || '').trim();

    const badgeLabel =
      reviewTarget === 'profile'
        ? tr('Profile Review', 'Avis Profil', 'تقييم الملف الشخصي')
        : tr('Listing Review', 'Avis Annonce', 'تقييم الإعلان');

    let title = '';
    if (reviewTarget === 'profile') {
      title = reviewerName
        ? tr(
            `${reviewerName} left a ${rating}★ review on your profile`,
            `${reviewerName} a laissé un avis ${rating}★ sur votre profil`,
            `أضاف ${reviewerName} تقييماً ${rating}★ على ملفك الشخصي`
          )
        : tr(
            `New ${rating}★ review on your profile`,
            `Nouvel avis ${rating}★ sur votre profil`,
            `تقييم جديد ${rating}★ على ملفك الشخصي`
          );
    } else {
      const shortItem = itemTitle ? itemTitle.slice(0, 45) : tr('your listing', 'votre annonce', 'إعلانك');
      title = reviewerName
        ? tr(
            `${reviewerName} left a ${rating}★ review on "${shortItem}"`,
            `${reviewerName} a laissé un avis ${rating}★ sur « ${shortItem} »`,
            `أضاف ${reviewerName} تقييماً ${rating}★ على "${shortItem}"`
          )
        : tr(
            `New ${rating}★ review on "${shortItem}"`,
            `Nouvel avis ${rating}★ sur « ${shortItem} »`,
            `تقييم جديد ${rating}★ على "${shortItem}"`
          );
    }

    const body = comment
      ? comment.startsWith('"')
        ? comment
        : `"${comment}"`
      : reviewTarget === 'profile'
        ? tr(
            'New rating added to your LOOPA owner profile.',
            'Nouvelle note ajoutée à votre profil propriétaire LOOPA.',
            'تمت إضافة تقييم جديد إلى ملفك الشخصي في LOOPA.'
          )
        : tr(
            `Rated your listing "${itemTitle || tr('item', 'article', 'المنتج')}".`,
            `A évalué votre annonce « ${itemTitle || 'article'} ».`,
            `قام بتقييم إعلانك "${itemTitle || 'المنتج'}".`
          );

    // Prefer specific /owners/... or /items/... link when action_url was defaulted to /dashboard
    const specificTarget =
      actionStr && actionStr !== '/dashboard'
        ? actionStr
        : linkStr || (isAdmin ? '/admin' : '/dashboard?tab=notifications');

    return {
      isChat: false,
      isReview: true,
      reviewTarget,
      rating,
      badgeLabel,
      title,
      body,
      senderId: String(payload.reviewer_id || ''),
      senderName: reviewerName || tr('LOOPA Member', 'Membre LOOPA', 'عضو LOOPA'),
      senderAvatarUrl: reviewerAvatarUrl,
      conversationId: '',
      isSenderAdmin: false,
      targetUrl: specificTarget,
    };
  }

  const badgeByType = {
    kyc: tr('Verification', 'Vérification', 'التوثيق'),
    booking: tr('Booking', 'Réservation', 'الحجز'),
    dispute: tr('Dispute', 'Litige', 'نزاع'),
    moderation: tr('Moderation', 'Modération', 'الإشراف'),
    edit_request: tr('Edit Request', 'Modification', 'طلب تعديل'),
    points: tr('Rewards', 'Récompenses', 'المكافآت'),
    account_suspended: tr('Account Notice', 'Avis Compte', 'تنبيه الحساب'),
    appeal_approved: tr('Appeal Approved', 'Recours Approuvé', 'قبول الاعتراض'),
    appeal_rejected: tr('Appeal Rejected', 'Recours Refusé', 'رفض الاعتراض'),
  };

  return {
    isChat: false,
    isReview: false,
    badgeLabel: badgeByType[n?.type] || '',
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

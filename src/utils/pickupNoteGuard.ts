export type PickupLocale = 'ar' | 'fr' | 'en';

export const PICKUP_NOTE_MAX_LENGTH = 300;

export function getPickupNotePlaceholder(locale: PickupLocale): string {
  if (locale === 'ar') {
    return 'مثال: قرب مدخل توين سنتر، أرسل رسالة في شات LOOPA قبل الوصول بـ 15 دقيقة';
  }
  if (locale === 'fr') {
    return "Ex : Près de l'entrée Twin Center, envoyez un message sur le chat LOOPA 15 min avant";
  }
  return 'e.g., Near Twin Center entrance, message me on LOOPA chat 15 mins before arrival';
}

function normalizeArabicDigits(input: string): string {
  return String(input || '')
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
}

function stripInvisible(input: string): string {
  return normalizeArabicDigits(input).replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\u00AD]/g, '');
}

const MSG_MAX_LEN: Record<PickupLocale, string> = {
  ar: 'يجب ألا تتجاوز ملاحظة التسليم 300 حرف.',
  fr: 'La note de remise ne peut pas dépasser 300 caractères.',
  en: 'Pickup note cannot exceed 300 characters.',
};

const MSG_PHONE: Record<PickupLocale, string> = {
  ar: 'يُمنع إدخال رقم هاتف في ملاحظة التسليم. استخدم شات LOOPA للتنسيق بعد تأكيد الحجز.',
  fr: 'Les numéros de téléphone sont interdits. Utilisez le chat LOOPA après confirmation.',
  en: 'Phone numbers are not allowed in pickup notes. Coordinate via LOOPA chat after booking.',
};

const MSG_SOCIAL: Record<PickupLocale, string> = {
  ar: 'يُمنع ذكر واتساب أو تطبيقات التواصل الخارجية أو الحسابات (@).',
  fr: 'Les liens ou mentions WhatsApp, Telegram, Instagram ou @pseudo sont interdits.',
  en: 'WhatsApp, Telegram, social links, or @handles are not allowed.',
};

const MSG_BYPASS: Record<PickupLocale, string> = {
  ar: 'يُمنع اقتراح الدفع خارج المنصة أو تجاوز عمولة LOOPA.',
  fr: 'Il est interdit de proposer un paiement hors plateforme ou sans commission.',
  en: 'Off-platform payment or commission-bypass wording is not allowed.',
};

/**
 * Mirrors server-side `validate_pickup_note_content` trigger rules.
 * Empty/whitespace-only values are permitted (clearing deletes the row).
 */
export function validatePickupNote(note: string, locale: PickupLocale = 'en'): string | null {
  const safeLocale: PickupLocale = locale === 'ar' || locale === 'fr' ? locale : 'en';
  const trimmed = String(note || '').trim();
  if (!trimmed) return null;

  if (trimmed.length > PICKUP_NOTE_MAX_LENGTH) {
    return MSG_MAX_LEN[safeLocale];
  }

  const normalized = stripInvisible(trimmed);
  const lower = normalized.toLowerCase();
  const collapsed = lower.replace(/[\s.\-_/\\()[\]{},:;]+/g, '');

  // 1. Obfuscated or direct Moroccan phone numbers (05, 06, 07, +212, 00212)
  if (
    /(?:^|[^0-9])(?:0[567][0-9]{8}|(?:\+|00)?212[567][0-9]{8})(?:[^0-9]|$)/.test(collapsed) ||
    /(?:^|[^0-9])0[567][0-9]{6,10}(?:[^0-9]|$)/.test(collapsed) ||
    /(?:\+?212|00212)[\s.\-_/()]*[567][\s.\-_/()0-9]{6,}/.test(lower)
  ) {
    return MSG_PHONE[safeLocale];
  }

  // 2. External messaging apps, social links & @handles
  if (
    /(?:whatsapp|watsap|whatsap|wtsap|wa\.me|telegram|telegrame|t\.me|instagram|instagr\.am|facebook|fb\.com)/.test(
      lower
    ) ||
    /(?:whatsapp|watsap|whatsap|wtsap|wame|telegram|tme|instagram|instagr|facebook|fbcom)/.test(
      collapsed
    ) ||
    /(?:^|\s)@[a-z0-9_.]{3,30}\b/.test(lower) ||
    /(?:واتساب|واتس|وتساب|تيليغرام|تليغرام|انستا|انستغرام|انستقرام|فيسبوك)/.test(lower)
  ) {
    return MSG_SOCIAL[safeLocale];
  }

  // 3. Off-platform bypass phrases
  if (
    /(?:hors\s+site|hors\s+plateforme|hors\s+loopa|sans\s+commission|sans\s+frais|pay\s+cash\s+outside|cash\s+outside|outside\s+loopa)/.test(
      lower
    ) ||
    /(?:بدون عمولة|بلا عمولة|خارج الموقع|خارج المنصة|كاش خارج|خارج لووبا)/.test(lower)
  ) {
    return MSG_BYPASS[safeLocale];
  }

  return null;
}

// ============================================================================
// LOOPA — 3-Stage Zero-Cost AI Chat Security & Moderation Engine
// Supports: Moroccan Darija (Arabic & Latin/Arabizi), Modern Arabic, French, EN
// ============================================================================

export type ViolationType =
  | 'none'
  | 'profanity'
  | 'off_platform_bypass'
  | 'mutual_collusion'
  | 'harassment';

export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type InvolvedParties = 'sender_only' | 'both_users';

export interface AiVerdict {
  is_violation: boolean;
  violation_type: ViolationType;
  severity: Severity;
  involved_parties: InvolvedParties;
  confidence: number;
  reason_ar: string;
  reason_en: string;
}

export interface AnonymizedContextMessage {
  speaker: '[SENDER]' | '[OTHER_USER]';
  text: string;
}

export interface ModerationConfig {
  geminiApiKey?: string;
  geminiModel?: string;
  cfAccountId?: string;
  cfApiToken?: string;
  cfModel?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface ModerationPipelineResult {
  allowed: boolean;
  blocked: boolean;
  stage: 1 | 2 | 3;
  aiCalled: boolean;
  aiProvider: 'fast_pass' | 'regex' | 'gemini' | 'cloudflare' | 'fallback_pending';
  moderationFlag: string | null;
  verdict: AiVerdict;
  diagnostics?: {
    geminiAttempted?: boolean;
    geminiStatus?: number | string;
    cloudflareAttempted?: boolean;
    cloudflareStatus?: number | string;
  };
}

// Convert Arabic-Indic digits (٠-٩) & Eastern Arabic digits (۰-۹) -> ASCII 0-9
export function normalizeDigits(input: string): string {
  return String(input || '')
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
}

// Strip zero-width characters, diacritics (tashkeel), normalize Arabic letters
export function stripInvisibleAndDiacritics(input: string): string {
  return normalizeDigits(input)
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\u00AD]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
}

// Normalize for word/slur/handle scanning while keeping Arabizi digits (3, 7, 9) readable
export function normalizeForKeywordScan(input: string): string {
  return stripInvisibleAndDiacritics(input)
    .toLowerCase()
    .replace(/\u200c/g, '')
    .replace(/[$]/g, 's')
    .replace(/[!]/g, 'i')
    .replace(/\s+/g, ' ')
    .trim();
}

// Collapse separator obfuscation like "w a t . s a p", "0 6 . 1 2 - 3 4"
function collapseSeparators(input: string): string {
  return stripInvisibleAndDiacritics(input)
    .toLowerCase()
    .replace(/[\s.\-_/*|~•·()\[\]{},:;]+/g, '');
}

const CASUAL_WHITELIST = new Set([
  'salam',
  'slm',
  'salam alaykum',
  'salam alaikum',
  'labas',
  'marhba',
  'bonjour',
  'bonsoir',
  'salut',
  'hello',
  'hi',
  'hey',
  'merci',
  'merci beaucoup',
  'shukran',
  'chokran',
  'choukran',
  'ok',
  'okay',
  'dac',
  'daccord',
  "d'accord",
  'wakha',
  'waha',
  'oui',
  'non',
  'la',
  'iyah',
  'yes',
  'no',
  'thanks',
  'thank you',
  'parfait',
  'super',
  'mzyan',
  'mezyan',
  'bip',
  'top',
  'السلام عليكم',
  'سلام',
  'مرحبا',
  'شكرا',
  'شكراً',
  'واخا',
  'مزيان',
  'نعم',
  'لا',
  'تمام',
  'حسنا',
  'صباح الخير',
  'مساء الخير',
]);

// Severe explicit profanity / slurs across AR / Darija / FR / EN
const EXPLICIT_PROFANITY_PATTERNS: RegExp[] = [
  /\b(fuck|fucking|motherfucker|bitch|asshole|whore|slut|cunt|retard)\b/i,
  /\b(putain|connard|connasse|salope|encule|enculé|fdp|fils de pute|nique|nik|ntm|ta gueule|batard|bâtard|merde)\b/i,
  /\b(zamel|zaml|9ahba|kahba|9a7ba|qahba|weld l9ahba|wld l9ahba|mook|mok|tfo|tfoo|hmar|7mar|kelb|klb|9wd|qawed|9awed|sir t9awed|zbi|zebbi|tabon|krk|kerek|khra|kharya)\b/i,
  /(قحبة|ولد القحبة|زامل|قود|تقولب|ينعل|كلب|حمار|زب|طيز|كس امك|نيك|شرموطة|عرص|خرا)/,
];

// Obfuscated off-platform links & explicit social handles
const EXPLICIT_OFF_PLATFORM_PATTERNS: RegExp[] = [
  /(?:https?:\/\/)?(?:api\.whatsapp\.com|wa\.me)\/[0-9a-z?=&_-]*/i,
  /(?:https?:\/\/)?(?:t\.me|telegram\.me|telegram\.dog)\/[a-z0-9_]+/i,
  /(?:https?:\/\/)?(?:www\.)?(?:instagram\.com|instagr\.am|facebook\.com|fb\.com|snapchat\.com)\/[a-z0-9_.]+/i,
  /(?:^|\s)@[a-z0-9_.]{3,30}\b/i,
];

// Soft / context-dependent signals that escalate to Stage 3 AI
const SUSPICIOUS_SIGNAL_TERMS: RegExp[] = [
  /\b(whatsapp|whatsap|watsap|watsapp|wtsap|wattsapp|wtsp|whsp|whatspp)\b/i,
  /\b(telegram|telegrame|insta|instagram|facebook|fb|snapchat|snap|viber)\b/i,
  /\b(nmra|nemra|nmrtk|nimero|numero|numéro|num|tel|tél|tele|téléphone|telephone|portable|gsm|appel|appelle|appelez|phone|number|contact|call me)\b/i,
  /\b(zero six|zero sept|zéro six|zéro sept|0six|0sept)\b/i,
  /\b(cash|espece|espèce|especes|hors site|hors plateforme|hors loopa|direct cash|outside loopa|off platform|pay direct|sans frais|sans commission)\b/i,
  /\b(3tini|a3tini|sift|sifet|siftli|dwim3aya|dwi m3aya|hder m3aya|tassel|tasel)\b/i,
  /(واتساب|واتس|وتساب|نمرتك|نمرة|نيميرو|تيليفون|تليفون|اتصل بيا|دوي معايا|صيفط ليا|تواصل معايا برا|خارج الموقع|خارج المنصة|بلا عمولة|كاش برا|صفر ستة|صفر سبعة|انستغرام|فيسبوك|تيليغرام)/,
  /(?:https?:\/\/|www\.)\S+/i,
];

// Detect obfuscated Moroccan phone numbers (`06`/`07`/`05`, `+212`, `00212`)
export function containsObfuscatedMoroccanPhone(raw: string): boolean {
  const normalized = stripInvisibleAndDiacritics(raw);

  // 1. Direct or separator-obfuscated sequences inside phone-like spans (only digits + separators)
  const phoneCandidateSpans = normalized.match(/(?:\+|00)?[\d\s.\-_/*()]{8,24}/g) || [];
  for (const span of phoneCandidateSpans) {
    const digitsOnly = span.replace(/\D/g, '');
    if (
      /^(0[567]\d{8}|212[567]\d{8}|00212[567]\d{8})$/.test(digitsOnly) ||
      /^(?:212|00212)[567]\d{6,}$/.test(digitsOnly) ||
      (/^0[567]\d{7,}$/.test(digitsOnly) && digitsOnly.length <= 12)
    ) {
      return true;
    }
  }

  // 2. Heavily interleaved letters/spaces around digits, e.g., "0.6.1.2.3.4.5.6.7.8"
  const collapsed = collapseSeparators(normalized);
  if (/(?:\+?212|00212)[567]\d{8}/.test(collapsed)) return true;
  // Standard 10-digit Moroccan prefix (`06`, `07`, `05`) followed by 8 digits without adjacent long number
  if (/(?:^|[^\d])0[567]\d{8}(?:$|[^\d])/.test(collapsed)) return true;

  // 3. Partial Moroccan mobile prefix combined with contact intent (e.g. "06 12 34 .." or "+212 6")
  if (/(?:\+?212|00212)[\s.\-]*[567]\d{3,}/.test(normalized)) return true;

  return false;
}

export interface Stage2Inspection {
  hardViolation: boolean;
  violationType: ViolationType;
  severity: Severity;
  reasonEn: string;
  reasonAr: string;
  suspiciousSignals: boolean;
  hasDigits: boolean;
  hasUrl: boolean;
}

// Explicit LOOPA OTP / handover-code coordination check (prevents false positives on "send ur otp number" etc.)
const OTP_CONTEXT_PATTERN =
  /(?:\b(?:otp|pin|code\s*otp|otp\s*code|handover\s*code|return\s*code|handover\s*otp|return\s*otp|code\s*(?:de\s*)?(?:remise|retour)|4[- ]?digits?|four[- ]?digits?)\b|رمز\s*(?:التسليم|الإرجاع|الكراء|التأكيد|الاستلام|otp)|كود\s*(?:التسليم|الإرجاع|otp)|أو\s*تي\s*بي|او\s*تي\s*بي)/i;

const EXPLICIT_EXTERNAL_PAYMENT_OR_PLATFORM =
  /(?:whatsapp|whatsap|watsap|watsapp|wtsap|wtsp|telegram|telegrame|insta|instagram|facebook|fb\.com|snapchat|viber|paypal|cih|attijari|wafacash|cashplus|western\s*union|hors\s*(?:site|plateforme|loopa)|outside\s*loopa|off\s*platform|sans\s*(?:frais|commission)|بلا\s*عمولة|خارج\s*(?:الموقع|المنصة)|واتساب|وتساب|تيليغرام|انستغرام|فيسبوك)/i;

export function isSafeLoopaOtpContext(text: string): boolean {
  const asciiNormalized = stripInvisibleAndDiacritics(text);
  const cleaned = normalizeForKeywordScan(text);
  const collapsed = collapseSeparators(text);

  if (!OTP_CONTEXT_PATTERN.test(asciiNormalized) && !OTP_CONTEXT_PATTERN.test(cleaned)) {
    return false;
  }
  if (containsObfuscatedMoroccanPhone(text)) return false;
  if (EXPLICIT_OFF_PLATFORM_PATTERNS.some((rx) => rx.test(asciiNormalized) || rx.test(collapsed))) {
    return false;
  }
  if (EXPLICIT_PROFANITY_PATTERNS.some((rx) => rx.test(cleaned) || rx.test(collapsed))) {
    return false;
  }
  if (EXPLICIT_EXTERNAL_PAYMENT_OR_PLATFORM.test(asciiNormalized) || EXPLICIT_EXTERNAL_PAYMENT_OR_PLATFORM.test(cleaned)) {
    return false;
  }
  return true;
}

export function inspectStage2(text: string): Stage2Inspection {
  const cleaned = normalizeForKeywordScan(text);
  const collapsed = collapseSeparators(text);
  const asciiNormalized = stripInvisibleAndDiacritics(text);
  const hasDigits = /\d/.test(asciiNormalized);
  const hasUrl = /(?:https?:\/\/|www\.|wa\.me\/|t\.me\/|\.[a-z]{2,4}\/)/i.test(asciiNormalized);

  if (containsObfuscatedMoroccanPhone(text)) {
    return {
      hardViolation: true,
      violationType: 'off_platform_bypass',
      severity: 'medium',
      reasonEn: 'Sharing phone numbers or attempting off-platform contact is not allowed on LOOPA.',
      reasonAr: 'يُمنع مشاركة أرقام الهاتف أو محاولة التواصل خارج منصة LOOPA لحماية الضمان.',
      suspiciousSignals: true,
      hasDigits,
      hasUrl,
    };
  }

  if (
    EXPLICIT_OFF_PLATFORM_PATTERNS.some((rx) => rx.test(asciiNormalized) || rx.test(collapsed)) ||
    /(whatsapp\.com|wame\/|t\.me\/|telegram\.me\/)/.test(collapsed)
  ) {
    return {
      hardViolation: true,
      violationType: 'off_platform_bypass',
      severity: 'medium',
      reasonEn: 'External messaging links or social handles are blocked to protect your Escrow.',
      reasonAr: 'تم حظر روابط التواصل الخارجية لحماية أموال الضمان داخل المنصة.',
      suspiciousSignals: true,
      hasDigits,
      hasUrl,
    };
  }

  if (EXPLICIT_PROFANITY_PATTERNS.some((rx) => rx.test(cleaned) || rx.test(collapsed))) {
    return {
      hardViolation: true,
      violationType: 'profanity',
      severity: 'medium',
      reasonEn: 'Abusive language or profanity violates LOOPA community safety guidelines.',
      reasonAr: 'السبّ أو الألفاظ المسيئة مخالفة لقواعد السلامة في LOOPA.',
      suspiciousSignals: true,
      hasDigits,
      hasUrl,
    };
  }

  // Genuine LOOPA OTP queries ("send ur number of otp", "4-digit otp code") stay safe without triggering Stage 3 false alarms
  if (isSafeLoopaOtpContext(text)) {
    return {
      hardViolation: false,
      violationType: 'none',
      severity: 'low',
      reasonEn: '',
      reasonAr: '',
      suspiciousSignals: false,
      hasDigits: false,
      hasUrl,
    };
  }

  const suspiciousSignals =
    hasUrl ||
    SUSPICIOUS_SIGNAL_TERMS.some((rx) => rx.test(cleaned) || rx.test(asciiNormalized) || rx.test(collapsed));

  return {
    hardViolation: false,
    violationType: 'none',
    severity: 'low',
    reasonEn: '',
    reasonAr: '',
    suspiciousSignals,
    hasDigits,
    hasUrl,
  };
}

export function isTrivialFastPass(text: string, stage2: Stage2Inspection): boolean {
  const trimmed = String(text || '').trim();
  if (!trimmed) return true;
  if (/^\[IMG\]https?:\/\/\S+$/i.test(trimmed)) return true;
  if (isSafeLoopaOtpContext(trimmed)) return true;

  if (stage2.hardViolation || stage2.suspiciousSignals || stage2.hasDigits || stage2.hasUrl) {
    return false;
  }

  const normalizedWords = normalizeForKeywordScan(trimmed)
    .replace(/[.,!?؟،؛:;'"()\[\]]+/g, ' ')
    .trim();

  if (CASUAL_WHITELIST.has(normalizedWords)) {
    return true;
  }

  const words = normalizedWords.split(/\s+/).filter(Boolean);
  return words.length < 3;
}

export function buildModerationPrompt(
  currentText: string,
  recentHistory: AnonymizedContextMessage[]
): string {
  const historyLines =
    recentHistory.length === 0
      ? '(No prior messages in this thread)'
      : recentHistory
          .slice(-5)
          .map((m, idx) => `${idx + 1}. ${m.speaker}: ${m.text}`)
          .join('\n');

  return [
    'You are LOOPA Trust & Safety AI Moderator for LOOPA, a Moroccan peer-to-peer rental marketplace with Escrow and 4-digit OTP codes.',
    'Analyze [SENDER]\'s new message IN CONTEXT of the last 5 messages accurately and avoid false positives.',
    'Languages supported: Moroccan Darija (Arabic & Latin/Arabizi like 3, 7, 9, watsap, nmrtk, 3tini, m3aya), Modern Arabic, French, and English.',
    '',
    'LEGITIMATE / ALWAYS ALLOWED (RETURN is_violation: false):',
    '1. 4-DIGIT OTP VERIFICATION CODES: On LOOPA, renters and owners exchange a 4-digit Handover OTP and Return OTP inside booking chat to confirm pickup/return. Any message asking for or sharing the OTP (e.g., "send ur number of otp", "give me otp code", "what is the 4-digit number", "3tini code otp", "رمز التسليم", or sharing a standalone 4-digit OTP like "8609") is 100% ALLOWED (`is_violation: false`). NEVER confuse "OTP number" with a phone number!',
    '2. RENTAL LOGISTICS & SPECS: Pickup locations/landmarks (e.g. Maarif, Gueliz), meetup times ("at 5pm", "17h30"), dates, condition questions, prices/deposits in MAD/DH ("200 MAD", "1500 dh"), and equipment model numbers ("Sony A7 III", "DJI Mini 3", "128GB").',
    '',
    'VIOLATIONS TO BLOCK (ONLY WHEN GENUINE):',
    '1. "off_platform_bypass": [SENDER] shares or solicits personal phone numbers (Moroccan 06/07/+212), WhatsApp/Telegram/Instagram/Facebook/Snapchat handles or links, or asks to pay via external cash/bank transfer (CIH/Attijari/PayPal) outside LOOPA to bypass fees/escrow.',
    '2. "profanity" / "harassment": Clear insults, slurs, threats, or abusive harassment.',
    '3. "mutual_collusion": ONLY when BOTH [OTHER_USER] in recent history AND [SENDER] explicitly agree to move off LOOPA together.',
    '',
    'SEVERITY CALIBRATION (CRITICAL — CONTROLS PROGRESSIVE STRIKES):',
    '- "low" or "medium": Phone number, social link/handle, off-platform cash suggestion, mild profanity (triggers message removal + strike warning; user gets suspended ONLY after 3 repeated violations).',
    '- "high": Explicit repeated harassment or clear intentional scam.',
    '- "critical": ONLY severe violence threats, extortion, CSAM, or malicious phishing links.',
    '',
    'RETURN STRICT JSON ONLY matching exact schema:',
    '{"is_violation": boolean, "violation_type": "none"|"profanity"|"off_platform_bypass"|"mutual_collusion"|"harassment", "severity": "low"|"medium"|"high"|"critical", "involved_parties": "sender_only"|"both_users", "confidence": number, "reason_ar": "شرح مختصر بالعربية", "reason_en": "Short explanation in English"}',
    '',
    'RECENT CONVERSATION (ANONYMIZED):',
    historyLines,
    '',
    `NEW MESSAGE FROM [SENDER]: ${currentText}`,
  ].join('\n');
}

function parseVerdictJson(rawText: string): AiVerdict | null {
  const cleaned = String(rawText || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;

  try {
    const parsed = JSON.parse(jsonMatch[0]);
    const allowedTypes: ViolationType[] = [
      'none',
      'profanity',
      'off_platform_bypass',
      'mutual_collusion',
      'harassment',
    ];
    const allowedSeverities: Severity[] = ['low', 'medium', 'high', 'critical'];

    const isViolation = Boolean(parsed.is_violation);
    const vType = allowedTypes.includes(parsed.violation_type)
      ? (parsed.violation_type as ViolationType)
      : isViolation
        ? 'off_platform_bypass'
        : 'none';
    const severity = allowedSeverities.includes(parsed.severity)
      ? (parsed.severity as Severity)
      : isViolation
        ? 'medium'
        : 'low';
    const parties: InvolvedParties =
      parsed.involved_parties === 'both_users' && isViolation ? 'both_users' : 'sender_only';
    const confidence =
      typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
        ? Math.min(1, Math.max(0, parsed.confidence))
        : 0.85;

    return {
      is_violation: isViolation,
      violation_type: isViolation ? vType : 'none',
      severity: isViolation ? severity : 'low',
      involved_parties: parties,
      confidence,
      reason_ar: String(parsed.reason_ar || (isViolation ? 'محتوى مخالف لقواعد الأمان في LOOPA.' : '')),
      reason_en: String(parsed.reason_en || (isViolation ? 'Message violates LOOPA safety guidelines.' : '')),
    };
  } catch {
    return null;
  }
}

async function callGeminiProvider(
  prompt: string,
  apiKey: string,
  model: string,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<{ verdict: AiVerdict | null; status: number | string }> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          maxOutputTokens: 256,
        },
      }),
    });

    if (!res.ok) {
      return { verdict: null, status: res.status };
    }

    const payload = await res.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const verdict = parseVerdictJson(rawText);
    return { verdict, status: verdict ? 200 : 'invalid_json' };
  } catch (err) {
    return { verdict: null, status: err instanceof Error ? err.message : 'network_error' };
  }
}

async function callCloudflareProvider(
  prompt: string,
  accountId: string,
  apiToken: string,
  model: string,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<{ verdict: AiVerdict | null; status: number | string }> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    accountId
  )}/ai/run/${model}`;

  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        messages: [
          {
            role: 'system',
            content: 'Return strictly valid JSON only matching the requested schema. No extra prose.',
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.1,
        max_tokens: 256,
      }),
    });

    if (!res.ok) {
      return { verdict: null, status: res.status };
    }

    const payload = await res.json();
    const rawText = payload?.result?.response ?? payload?.result?.output_text ?? '';
    const verdict = parseVerdictJson(
      typeof rawText === 'string' ? rawText : JSON.stringify(rawText || {})
    );
    return { verdict, status: verdict ? 200 : 'invalid_json' };
  } catch (err) {
    return { verdict: null, status: err instanceof Error ? err.message : 'network_error' };
  }
}

export async function runThreeStageModeration(
  content: string,
  recentHistory: AnonymizedContextMessage[],
  config: ModerationConfig = {}
): Promise<ModerationPipelineResult> {
  const stage2 = inspectStage2(content);

  // Stage 1 — Trivial Message Fast-Pass (0 AI calls)
  if (isTrivialFastPass(content, stage2)) {
    return {
      allowed: true,
      blocked: false,
      stage: 1,
      aiCalled: false,
      aiProvider: 'fast_pass',
      moderationFlag: null,
      verdict: {
        is_violation: false,
        violation_type: 'none',
        severity: 'low',
        involved_parties: 'sender_only',
        confidence: 1,
        reason_ar: '',
        reason_en: '',
      },
    };
  }

  // Check if recent history from [OTHER_USER] suggests potential two-way collusion
  const otherHistorySuggestsOffPlatform = recentHistory.some(
    (m) => m.speaker === '[OTHER_USER]' && inspectStage2(m.text).suspiciousSignals
  );

  // Stage 2 — Fast RegEx & Obfuscation Pre-Filter (0 AI calls when unilateral/clear)
  if (stage2.hardViolation && !otherHistorySuggestsOffPlatform) {
    return {
      allowed: false,
      blocked: true,
      stage: 2,
      aiCalled: false,
      aiProvider: 'regex',
      moderationFlag: `blocked_regex_${stage2.violationType}`,
      verdict: {
        is_violation: true,
        violation_type: stage2.violationType,
        severity: stage2.severity,
        involved_parties: 'sender_only',
        confidence: 0.99,
        reason_ar: stage2.reasonAr,
        reason_en: stage2.reasonEn,
      },
    };
  }

  // Stage 3 — Context-Aware Free AI Analysis (Gemini Primary -> Cloudflare Failover)
  const fetchImpl = config.fetchImpl || fetch;
  const timeoutMs = config.timeoutMs ?? 6500;
  const geminiKey = (config.geminiApiKey || '').trim();
  const geminiModel = (config.geminiModel || 'gemini-3.5-flash-lite').trim();
  const cfAccountId = (config.cfAccountId || '').trim();
  const cfToken = (config.cfApiToken || '').trim();
  const cfModel = (config.cfModel || '@cf/meta/llama-3.1-8b-instruct').trim();

  const prompt = buildModerationPrompt(content, recentHistory);
  const diagnostics: ModerationPipelineResult['diagnostics'] = {};

  // Primary Free Provider: Google AI Studio (Gemini)
  if (geminiKey) {
    diagnostics.geminiAttempted = true;
    const gemRes = await callGeminiProvider(prompt, geminiKey, geminiModel, fetchImpl, timeoutMs);
    diagnostics.geminiStatus = gemRes.status;

    if (gemRes.verdict) {
      // If Stage 2 detected hard regex violation and Gemini missed it, enforce regex block safely
      if (stage2.hardViolation && !gemRes.verdict.is_violation) {
        return {
          allowed: false,
          blocked: true,
          stage: 2,
          aiCalled: true,
          aiProvider: 'regex',
          moderationFlag: `blocked_regex_${stage2.violationType}`,
          verdict: {
            is_violation: true,
            violation_type: stage2.violationType,
            severity: stage2.severity,
            involved_parties: 'sender_only',
            confidence: 0.98,
            reason_ar: stage2.reasonAr,
            reason_en: stage2.reasonEn,
          },
          diagnostics,
        };
      }

      return {
        allowed: !gemRes.verdict.is_violation,
        blocked: gemRes.verdict.is_violation,
        stage: 3,
        aiCalled: true,
        aiProvider: 'gemini',
        moderationFlag: gemRes.verdict.is_violation ? `blocked_ai_${gemRes.verdict.violation_type}` : 'ai_clean',
        verdict: gemRes.verdict,
        diagnostics,
      };
    }
  }

  // Automatic Failover: Cloudflare Workers AI on Gemini 429 / 5xx / timeout / missing key
  if (cfAccountId && cfToken) {
    diagnostics.cloudflareAttempted = true;
    const cfRes = await callCloudflareProvider(prompt, cfAccountId, cfToken, cfModel, fetchImpl, timeoutMs);
    diagnostics.cloudflareStatus = cfRes.status;

    if (cfRes.verdict) {
      if (stage2.hardViolation && !cfRes.verdict.is_violation) {
        return {
          allowed: false,
          blocked: true,
          stage: 2,
          aiCalled: true,
          aiProvider: 'regex',
          moderationFlag: `blocked_regex_${stage2.violationType}`,
          verdict: {
            is_violation: true,
            violation_type: stage2.violationType,
            severity: stage2.severity,
            involved_parties: 'sender_only',
            confidence: 0.98,
            reason_ar: stage2.reasonAr,
            reason_en: stage2.reasonEn,
          },
          diagnostics,
        };
      }

      return {
        allowed: !cfRes.verdict.is_violation,
        blocked: cfRes.verdict.is_violation,
        stage: 3,
        aiCalled: true,
        aiProvider: 'cloudflare',
        moderationFlag: cfRes.verdict.is_violation ? `blocked_ai_${cfRes.verdict.violation_type}` : 'ai_clean',
        verdict: cfRes.verdict,
        diagnostics,
      };
    }
  }

  // Graceful Degradation if BOTH AI providers failed or are unconfigured:
  // Hard-block if Stage 2 matched explicit phone/link/slur; otherwise allow with pending_manual_review
  if (stage2.hardViolation) {
    return {
      allowed: false,
      blocked: true,
      stage: 2,
      aiCalled: Boolean(diagnostics.geminiAttempted || diagnostics.cloudflareAttempted),
      aiProvider: 'regex',
      moderationFlag: `blocked_regex_${stage2.violationType}`,
      verdict: {
        is_violation: true,
        violation_type: stage2.violationType,
        severity: stage2.severity,
        involved_parties: otherHistorySuggestsOffPlatform ? 'both_users' : 'sender_only',
        confidence: 0.95,
        reason_ar: stage2.reasonAr,
        reason_en: stage2.reasonEn,
      },
      diagnostics,
    };
  }

  return {
    allowed: true,
    blocked: false,
    stage: 3,
    aiCalled: Boolean(diagnostics.geminiAttempted || diagnostics.cloudflareAttempted),
    aiProvider: 'fallback_pending',
    moderationFlag: 'pending_manual_review',
    verdict: {
      is_violation: false,
      violation_type: 'none',
      severity: 'low',
      involved_parties: 'sender_only',
      confidence: 0,
      reason_ar: '',
      reason_en: '',
    },
    diagnostics,
  };
}

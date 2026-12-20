import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';

const RESEND_COOLDOWN_SECONDS = 60;

export function getWebmailProvider(email = '') {
  const domain = String(email || '').trim().toLowerCase().split('@')[1] || '';
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    return { name: 'Gmail', url: 'https://mail.google.com/' };
  }
  if (['outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'hotmail.fr', 'outlook.fr'].includes(domain)) {
    return { name: 'Outlook', url: 'https://outlook.live.com/mail/' };
  }
  if (domain.startsWith('yahoo.')) {
    return { name: 'Yahoo Mail', url: 'https://mail.yahoo.com/' };
  }
  if (domain === 'icloud.com' || domain === 'me.com' || domain === 'mac.com') {
    return { name: 'iCloud Mail', url: 'https://www.icloud.com/mail/' };
  }
  if (domain === 'proton.me' || domain === 'protonmail.com') {
    return { name: 'Proton Mail', url: 'https://mail.proton.me/' };
  }
  return null;
}

export function EmailConfirmationPanel({
  email,
  mode = 'signup', // 'signup' | 'oauth'
  userId = '',
  onBack,
  onVerified,
  onSignOut,
}) {
  const { tr } = useLanguage();
  const { addToast } = useToast();
  const webmail = getWebmailProvider(email);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(mode === 'signup' ? RESEND_COOLDOWN_SECONDS : 0);
  const [initialSending, setInitialSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const autoSendStartedRef = useRef(false);

  // Cooldown countdown timer
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const sendConfirmationEmail = useCallback(
    async ({ silent = false } = {}) => {
      if (!supabase || !email) return false;
      setSendError('');
      if (silent) {
        setInitialSending(true);
      } else {
        setResending(true);
      }
      try {
        const { error } =
          mode === 'oauth'
            ? await supabase.auth.signInWithOtp({
                email: email.trim(),
                options: {
                  shouldCreateUser: false,
                  emailRedirectTo: `${window.location.origin}/auth?type=oauth_confirm`,
                },
              })
            : await supabase.auth.resend({
                type: 'signup',
                email: email.trim(),
                options: {
                  emailRedirectTo: `${window.location.origin}/auth?type=signup`,
                },
              });

        if (error) {
          setSendError(error.message);
          if (!silent) {
            addToast({
              title: tr('Could not resend email', 'Échec de renvoi', 'تعذر إعادة الإرسال'),
              description: error.message,
              type: 'error',
            });
          }
          return false;
        }

        setCooldown(RESEND_COOLDOWN_SECONDS);
        if (!silent) {
          addToast({
            title: tr('Confirmation email sent!', 'E-mail de confirmation envoyé !', 'تم إرسال رسالة التأكيد!'),
            description: tr(
              `Check ${email} and click the button inside.`,
              `Vérifiez ${email} et cliquez sur le bouton reçu.`,
              `تحقق من ${email} واضغط على زر التأكيد داخل الرسالة.`
            ),
            type: 'success',
          });
        }
        return true;
      } finally {
        setInitialSending(false);
        setResending(false);
      }
    },
    [email, mode, addToast, tr]
  );

  // Auto-send confirmation email once for newly connected Google OAuth accounts
  useEffect(() => {
    if (mode !== 'oauth' || !email || !supabase || autoSendStartedRef.current) return;
    const storageKey = `loopa-oauth-confirm-sent-${userId || email}`;
    if (typeof window !== 'undefined' && window.sessionStorage.getItem(storageKey) === '1') {
      return;
    }
    autoSendStartedRef.current = true;
    sendConfirmationEmail({ silent: true }).then((ok) => {
      if (ok && typeof window !== 'undefined') {
        window.sessionStorage.setItem(storageKey, '1');
      }
    });
  }, [mode, email, userId, sendConfirmationEmail]);

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const cleaned = otpCode.replace(/\D/g, '').trim();
    if (!supabase || cleaned.length < 6 || cleaned.length > 8) {
      addToast({
        title: tr('Enter the verification code', 'Entrez le code de vérification', 'أدخل رمز التحقق'),
        description: tr(
          'Paste the full 6- or 8-digit code from your email.',
          'Collez le code complet (6 ou 8 chiffres) reçu par e-mail.',
          'الصق الرمز الكامل (6 أو 8 أرقام) من بريدك الإلكتروني.'
        ),
        type: 'error',
      });
      return;
    }
    setVerifyingOtp(true);
    setSendError('');
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: cleaned,
        type: 'email',
      });
      if (error) {
        setSendError(error.message);
        addToast({
          title: tr('Invalid or expired code', 'Code invalide ou expiré', 'الرمز غير صحيح أو منتهي الصلاحية'),
          description: error.message,
          type: 'error',
        });
        return;
      }
      await supabase.rpc('mark_email_verified');
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(`loopa-oauth-confirm-sent-${userId || email}`);
      }
      addToast({
        title: tr('Email confirmed!', 'E-mail confirmé !', 'تم تأكيد البريد الإلكتروني!'),
        description: tr(
          'Your LOOPA account is now verified and active.',
          'Votre compte LOOPA est maintenant vérifié et actif.',
          'حسابك في LOOPA موثق ومفعّل الآن.'
        ),
        type: 'success',
      });
      onVerified?.();
    } finally {
      setVerifyingOtp(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="max-w-md space-y-5"
    >
      {/* Glowing Mail Badge */}
      <div className="flex items-center gap-3">
        <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-loop-gradient text-white shadow-glow">
          <MailCheck className="h-7 w-7" />
        </div>
        <div>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
            <ShieldCheck className="h-3 w-3" />
            {tr('Step 1 of 1', 'Dernière étape', 'الخطوة الأخيرة')}
          </span>
          <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {webmail?.name === 'Gmail'
              ? tr('Confirm your Gmail', 'Confirmez votre Gmail', 'أكد بريدك Gmail')
              : tr('Check your inbox', 'Vérifiez votre boîte e-mail', 'تحقق من بريدك الإلكتروني')}
          </h2>
        </div>
      </div>

      {/* Sent-to Address Pill */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] p-4 space-y-2.5">
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {mode === 'oauth'
            ? tr(
                'We sent a verification email to confirm your account ownership. Click the button inside the email (or enter the 6-digit code below) to finish signing up:',
                'Nous avons envoyé un e-mail de confirmation pour valider votre compte. Cliquez sur le bouton dans l’e-mail (ou saisissez le code à 6 chiffres) pour terminer l’inscription :',
                'أرسلنا رسالة تحقق لتأكيد ملكية حسابك. اضغط على الزر داخل الرسالة (أو أدخل الرمز المكون من 6 أرقام أدناه) لإتمام التسجيل:'
              )
            : tr(
                'We sent a confirmation link to activate your LOOPA account. Open the email and click "Confirm My Email":',
                'Nous avons envoyé un lien de confirmation pour activer votre compte LOOPA. Ouvrez l’e-mail et cliquez sur « Confirm My Email » :',
                'أرسلنا رابط تأكيد لتفعيل حسابك في LOOPA. افتح الرسالة واضغط على زر « Confirm My Email »:'
              )}
        </p>
        <div className="inline-flex max-w-full items-center gap-2 rounded-xl border border-[#E84393]/30 bg-[#E84393]/10 px-3 py-1.5 font-mono text-xs font-semibold text-slate-900 dark:text-white">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#E84393]" />
          <span className="truncate">{email}</span>
        </div>
        {initialSending && (
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-300">
            <Loader2 className="h-3 w-3 animate-spin" />
            {tr('Sending confirmation email...', 'Envoi de l’e-mail de confirmation...', 'جاري إرسال رسالة التأكيد...')}
          </p>
        )}
      </div>

      {/* Checklist Steps */}
      <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
        {[
          tr('Open your inbox (and check Spam / Promotions if needed).', 'Ouvrez votre boîte mail (et vérifiez les Spams / Promotions).', 'افتح بريدك الإلكتروني (وتحقق من مجلد الرسائل غير المرغوب فيها أو العروض).'),
          mode === 'oauth'
            ? tr('Click "Sign In to LOOPA" or copy the 6-digit code.', 'Cliquez sur « Sign In to LOOPA » ou copiez le code à 6 chiffres.', 'اضغط على زر التأكيد داخل الرسالة أو انسخ الرمز المكون من 6 أرقام.')
            : tr('Click "Confirm My Email" to activate your account.', 'Cliquez sur « Confirm My Email » pour activer votre compte.', 'اضغط على زر « Confirm My Email » لتفعيل حسابك.'),
          tr('You will be signed in to LOOPA automatically.', 'Vous serez redirigé vers LOOPA automatiquement.', 'سيتم نقلك تلقائياً إلى حسابك على LOOPA.'),
        ].map((step, idx) => (
          <li key={idx} className="flex items-start gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 dark:bg-white/10 text-[10px] font-bold text-slate-700 dark:text-slate-200">
              {idx + 1}
            </span>
            <span className="pt-0.5 leading-relaxed">{step}</span>
          </li>
        ))}
      </ol>

      {sendError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200">
          {sendError}
        </div>
      )}

      {/* Optional OTP verification form for OAuth users */}
      {mode === 'oauth' && (
        <form onSubmit={handleVerifyOtp} className="space-y-2.5 pt-1">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {tr('Or enter the verification code from your email', 'Ou saisissez le code reçu par e-mail', 'أو أدخل رمز التحقق المرسل لبريدك')}
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <KeyRound className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={12}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="123456"
                className="loopa-input ps-9 font-mono text-sm tracking-[0.22em]"
              />
            </div>
            <button
              type="submit"
              disabled={verifyingOtp || otpCode.length < 6}
              className="shrink-0 rounded-xl bg-loop-gradient px-4 py-2.5 text-xs font-bold text-white shadow-glow disabled:opacity-50 transition-opacity"
            >
              {verifyingOtp ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                tr('Verify', 'Vérifier', 'تأكيد')
              )}
            </button>
          </div>
        </form>
      )}

      {/* Primary Action Buttons */}
      <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
        {webmail && (
          <a
            href={webmail.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold transition-opacity hover:opacity-95 ${
              mode === 'oauth'
                ? 'border border-slate-200 dark:border-white/15 bg-white/90 dark:bg-white/[0.06] text-slate-800 dark:text-white'
                : 'bg-loop-gradient text-white shadow-glow'
            }`}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {tr(`Open ${webmail.name}`, `Ouvrir ${webmail.name}`, `فتح ${webmail.name}`)}
          </a>
        )}
        <button
          type="button"
          onClick={() => sendConfirmationEmail({ silent: false })}
          disabled={resending || initialSending || cooldown > 0}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.05] px-4 py-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/25 disabled:opacity-55 transition-colors"
        >
          {resending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          {cooldown > 0
            ? tr(`Resend in ${cooldown}s`, `Renvoyer (${cooldown}s)`, `إعادة الإرسال (${cooldown}ث)`)
            : tr('Resend Email', 'Renvoyer l’e-mail', 'إعادة إرسال الرسالة')}
        </button>
      </div>

      {/* Footer Escape Link */}
      <div className="pt-1">
        {mode === 'oauth' ? (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {tr('Use a different email account', 'Utiliser un autre compte e-mail', 'استخدام حساب بريد إلكتروني آخر')}
          </button>
        ) : (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {tr('Back to Sign In', 'Retour à la connexion', 'العودة لتسجيل الدخول')}
          </button>
        )}
      </div>
    </motion.div>
  );
}

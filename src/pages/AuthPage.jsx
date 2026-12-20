import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, ExternalLink, Eye, EyeOff, Leaf, Loader2, Lock, Mail, MapPin, ShieldCheck, Sparkles, User } from 'lucide-react';
import { LoopaLogo } from '../components/ui/LoopaLogo';
import { ModernSelect } from '../components/ui/ModernSelect';
import { MoroccanPhoneInput } from '../components/ui/MoroccanPhoneInput';
import { ZelligePattern } from '../components/ui/ZelligePattern';
import { EmailConfirmationPanel, getWebmailProvider } from '../components/auth/EmailConfirmationPanel';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { getCitySelectOptions, normalizeMoroccanPhone, validateMoroccanPhone } from '../utils/loopaLogic';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    user,
    isAdmin,
    needsEmailConfirmation,
    refreshProfile,
    signOut,
    passwordRecovery,
    clearPasswordRecovery,
    clearVoluntarySignOut,
  } = useAuth();
  const { addToast } = useToast();
  const { lang, t, tr } = useLanguage();
  const redirectTo = location.state?.from || '/dashboard';

  useEffect(() => {
    clearVoluntarySignOut?.();
  }, [clearVoluntarySignOut]);

  const [tab, setTab] = useState(searchParams.get('tab') === 'signup' ? 'signup' : 'signin');

  useEffect(() => {
    const nextTab = searchParams.get('tab');
    setTab(nextTab === 'signup' ? 'signup' : 'signin');
    if (nextTab === 'signup' || nextTab === 'signin') {
      clearPasswordRecovery();
      setRecoveryMode(false);
    }
  }, [searchParams, clearPasswordRecovery]);

  const urlType = (
    searchParams.get('type') ||
    new URLSearchParams(typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '') : '').get('type') ||
    ''
  ).toLowerCase();

  const [forgotMode, setForgotMode] = useState(false);
  const [magicLinkSentTo, setMagicLinkSentTo] = useState('');
  const [magicSending, setMagicSending] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(
    () =>
      passwordRecovery ||
      urlType === 'recovery' ||
      urlType === 'invite' ||
      (typeof window !== 'undefined' &&
        (window.location.hash.includes('type=recovery') || window.location.search.includes('type=recovery')))
  );
  const [isInviteFlow] = useState(() => urlType === 'invite');
  const [verifiedBannerType, setVerifiedBannerType] = useState(() =>
    ['signup', 'email_change', 'magiclink', 'oauth_confirm'].includes(urlType) ? urlType : ''
  );
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  useEffect(() => {
    if (passwordRecovery || urlType === 'recovery' || urlType === 'invite') {
      setRecoveryMode(true);
    }
    if (['signup', 'email_change', 'magiclink', 'oauth_confirm'].includes(urlType)) {
      setVerifiedBannerType(urlType);
    }
  }, [passwordRecovery, urlType]);

  useEffect(() => {
    if (!supabase) return undefined;
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryMode(true);
      }
    });
    return () => sub?.subscription?.unsubscribe();
  }, []);

  // Form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Casablanca');
  const [accountType, setAccountType] = useState('user');
  const [businessName, setBusinessName] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const handleGoogleSignIn = async () => {
    if (!isSupabaseConfigured || !supabase) {
      addToast({
        title: tr('Supabase not configured', 'Supabase non configuré', 'Supabase غير مهيأ'),
        description: tr('Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.', 'Ajoutez vos clés dans .env.', 'أضف مفاتيح البيئة في ملف .env.'),
        type: 'error',
      });
      return;
    }
    setGoogleSubmitting(true);
    try {
      window.sessionStorage.setItem('loopa-oauth-pending', '1');
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) {
        window.sessionStorage.removeItem('loopa-oauth-pending');
        setGoogleSubmitting(false);
        addToast({
          title: tr('Google sign-in failed', 'Échec de connexion Google', 'فشل تسجيل الدخول عبر Google'),
          description: error.message,
          type: 'error',
        });
      }
    } catch (err) {
      window.sessionStorage.removeItem('loopa-oauth-pending');
      setGoogleSubmitting(false);
      addToast({
        title: tr('Google sign-in failed', 'Échec de connexion Google', 'فشل تسجيل الدخول عبر Google'),
        description: err?.message || 'OAuth error',
        type: 'error',
      });
    }
  };

  const renderGoogleOAuthBlock = () => (
    <div className="space-y-4">
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={submitting || googleSubmitting}
        className="w-full inline-flex items-center justify-center gap-3 rounded-xl border border-slate-200 dark:border-white/15 bg-white/95 dark:bg-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/[0.12] hover:border-slate-300 dark:hover:border-white/25 px-4 py-3 text-sm font-semibold text-slate-800 dark:text-white shadow-sm transition-all disabled:opacity-50"
      >
        {googleSubmitting ? (
          <Loader2 className="w-4 h-4 animate-spin text-[#E84393] shrink-0" />
        ) : (
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
        )}
        <span>
          {googleSubmitting
            ? tr('Redirecting to Google...', 'Redirection vers Google...', 'جاري التوجيه إلى Google...')
            : t('continueWithGoogle')}
        </span>
      </button>

      <div className="relative flex items-center py-0.5">
        <div className="flex-grow border-t border-slate-200 dark:border-white/10" />
        <span className="shrink mx-3 text-[11px] font-mono uppercase tracking-wider text-slate-400">
          {t('orWithEmail')}
        </span>
        <div className="flex-grow border-t border-slate-200 dark:border-white/10" />
      </div>
    </div>
  );

  const handleSignIn = async (e) => {
    e.preventDefault();
    if (!isSupabaseConfigured || !supabase) {
      addToast({ title: 'Supabase not configured', description: 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.', type: 'error' });
      return;
    }
    setSubmitting(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setSubmitting(false);
      if (String(error.message || '').toLowerCase().includes('email not confirmed')) {
        setPendingConfirmEmail(email.trim());
        addToast({
          title: tr('Confirm your email first', 'Confirmez d’abord votre e-mail', 'أكد بريدك الإلكتروني أولاً'),
          description: tr(
            `Open ${email.trim()} and click the confirmation button, or resend a new link below.`,
            `Ouvrez ${email.trim()} et cliquez sur le lien de confirmation, ou renvoyez-le ci-dessous.`,
            `افتح ${email.trim()} واضغط على رابط التأكيد أو أعد إرساله أدناه.`
          ),
          type: 'info',
          duration: 7000,
        });
        return;
      }
      addToast({ title: 'Sign in failed', description: error.message, type: 'error' });
      return;
    }
    let target = location.state?.from;
    if (data?.user?.id) {
      const { data: p } = await supabase
        .from('profiles')
        .select('role, account_status, suspended_until, suspension_reason')
        .eq('id', data.user.id)
        .maybeSingle();
      const isRestricted =
        p?.account_status === 'banned' ||
        (p?.account_status === 'suspended' &&
          (!p?.suspended_until || new Date(p.suspended_until) > new Date()));
      if (isRestricted) {
        setSubmitting(false);
        addToast({
          title:
            p?.account_status === 'banned'
              ? tr('Account Banned', 'Compte Banni', 'الحساب محظور')
              : tr('Account Suspended', 'Compte Suspendu', 'تم تعليق الحساب'),
          description: p.suspension_reason
            ? `${tr('Reason:', 'Motif :', 'السبب:')} ${p.suspension_reason}`
            : tr('Review your status and submit an appeal.', 'Consultez votre statut et soumettez un recours.', 'راجع حالة حسابك أو قدّم طلب مراجعة.'),
          type: 'error',
        });
        navigate('/account-suspended', { replace: true });
        return;
      }
      if (!target) {
        target = p?.role === 'admin' ? '/admin' : '/dashboard';
      }
    }
    setSubmitting(false);
    addToast({ title: tr('Welcome back to LOOPA!', 'Bon retour sur LOOPA !', 'مرحباً بعودتك إلى LOOPA!'), description: tr('Signed in securely.', 'Connexion sécurisée.', 'تم تسجيل الدخول بأمان.'), type: 'success' });
    navigate(target || redirectTo, { replace: true });
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    if (!isSupabaseConfigured || !supabase) {
      addToast({ title: 'Supabase not configured', description: 'Configure .env first.', type: 'error' });
      return;
    }
    if (!fullName.trim()) {
      addToast({ title: 'Full name required', type: 'error' });
      return;
    }
    if (!validateMoroccanPhone(phone)) {
      addToast({
        title: 'Invalid Moroccan phone number',
        description: 'Start with 06, 6, 07, or 7 after +212 (9 digits after 0, e.g. 0612345678).',
        type: 'error',
      });
      return;
    }
    const normalizedPhone = normalizeMoroccanPhone(phone);
    if (password.length < 6) {
      addToast({ title: 'Password must be at least 6 characters', type: 'error' });
      return;
    }
    if (password !== confirmPassword) {
      addToast({ title: 'Passwords do not match', type: 'error' });
      return;
    }
    if (!acceptedTerms) {
      addToast({ title: 'Please accept LOOPA Terms & Escrow Policy', type: 'error' });
      return;
    }

    setSubmitting(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth?type=signup`,
        data: {
          full_name: fullName.trim(),
          phone: normalizedPhone,
          city,
          role: accountType,
          business_name: accountType === 'business' ? businessName.trim() : '',
        },
      },
    });
    if (error) {
      setSubmitting(false);
      addToast({ title: 'Account creation failed', description: error.message, type: 'error' });
      return;
    }

    // Guarantee public.profiles row exists immediately when a session is returned
    if (data?.session && data?.user?.id) {
      const normalizedEmail = email.trim();
      const resolvedRole =
        normalizedEmail.toLowerCase() === 'loopaadmin@gmail.com'
          ? 'admin'
          : accountType === 'business'
            ? 'business'
            : 'user';

      await supabase.from('profiles').upsert(
        {
          id: data.user.id,
          email: normalizedEmail,
          full_name: fullName.trim() || normalizedEmail.split('@')[0],
          phone: normalizedPhone,
          city,
          role: resolvedRole,
          account_mode: resolvedRole === 'business' ? 'business' : 'renter',
          business_name: resolvedRole === 'business' ? businessName.trim() : '',
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );
    }

    setSubmitting(false);

    // Notify any open Admin Dashboard immediately so the new user appears without refresh
    if (supabase) {
      const syncCh = supabase.channel('admin-live-sync');
      syncCh.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          syncCh
            .send({ type: 'broadcast', event: 'sync', payload: { reason: 'signup' } })
            .finally(() => supabase.removeChannel(syncCh));
        }
      });
    }

    if (data?.session) {
      setPendingConfirmEmail('');
      addToast({ title: 'Account created!', description: 'Welcome to LOOPA Morocco.', type: 'success' });
      navigate(redirectTo, { replace: true });
    } else {
      setPendingConfirmEmail(email.trim());
      addToast({
        title: tr('Check your inbox', 'Vérifiez votre boîte e-mail', 'تحقق من بريدك الإلكتروني'),
        description: tr(
          `We sent a confirmation link to ${email.trim()}. Click the button inside to activate your account.`,
          `Nous avons envoyé un lien de confirmation à ${email.trim()}. Cliquez sur le bouton pour activer votre compte.`,
          `أرسلنا رابط تأكيد إلى ${email.trim()}. اضغط على الزر داخل الرسالة لتفعيل حسابك.`
        ),
        type: 'success',
        duration: 7000,
      });
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    if (!supabase || !email.trim()) {
      addToast({
        title: tr('Enter your email address', 'Entrez votre adresse e-mail', 'أدخل بريدك الإلكتروني'),
        type: 'error',
      });
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth?type=recovery`,
    });
    setSubmitting(false);
    if (error) {
      addToast({
        title: tr('Reset error', 'Erreur de réinitialisation', 'خطأ في الاستعادة'),
        description: error.message,
        type: 'error',
      });
      return;
    }
    addToast({
      title: tr('Password reset sent', 'Lien de réinitialisation envoyé', 'تم إرسال رابط الاستعادة'),
      description: tr(
        'Check your inbox for the password reset link.',
        'Vérifiez votre boîte e-mail pour le lien de réinitialisation.',
        'تحقق من بريدك الإلكتروني لفتح رابط استعادة كلمة المرور.'
      ),
      type: 'success',
    });
    setForgotMode(false);
  };

  const handleSendMagicLink = async () => {
    if (!isSupabaseConfigured || !supabase) {
      addToast({
        title: tr('Supabase not configured', 'Supabase non configuré', 'Supabase غير مهيأ'),
        type: 'error',
      });
      return;
    }
    if (!email.trim()) {
      addToast({
        title: tr('Enter your email first', 'Entrez d’abord votre e-mail', 'أدخل بريدك الإلكتروني أولاً'),
        description: tr(
          'Type your email address above to receive a one-click sign-in link.',
          'Saisissez votre e-mail ci-dessus pour recevoir un lien de connexion.',
          'اكتب بريدك الإلكتروني أعلاه لاستلام رابط الدخول السريع.'
        ),
        type: 'info',
      });
      return;
    }
    setMagicSending(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth?type=magiclink`,
      },
    });
    setMagicSending(false);
    if (error) {
      addToast({
        title: tr('Magic Link error', 'Erreur lien magique', 'تعذر إرسال الرابط السحري'),
        description: error.message,
        type: 'error',
      });
      return;
    }
    setMagicLinkSentTo(email.trim());
    addToast({
      title: tr('Magic Link sent!', 'Lien magique envoyé !', 'تم إرسال الرابط السحري!'),
      description: tr(
        `Check ${email.trim()} to sign in with one click.`,
        `Vérifiez ${email.trim()} pour vous connecter en un clic.`,
        `تحقق من ${email.trim()} لتسجيل الدخول بنقرة واحدة.`
      ),
      type: 'success',
      duration: 7000,
    });
  };

  const handleCompleteRecovery = async (e) => {
    e.preventDefault();
    if (!supabase) return;
    if (password.length < 6) {
      addToast({
        title: tr('Password must be at least 6 characters', 'Le mot de passe doit contenir au moins 6 caractères', 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل'),
        type: 'error',
      });
      return;
    }
    if (password !== confirmPassword) {
      addToast({
        title: tr('Passwords do not match', 'Les mots de passe ne correspondent pas', 'كلمتا المرور غير متطابقتين'),
        type: 'error',
      });
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (error) {
      addToast({
        title: tr('Could not reset password', 'Impossible de réinitialiser le mot de passe', 'تعذر تحديث كلمة المرور'),
        description: error.message,
        type: 'error',
      });
      return;
    }
    clearPasswordRecovery();
    setRecoveryMode(false);
    setPassword('');
    setConfirmPassword('');
    addToast({
      title: tr('Password updated!', 'Mot de passe mis à jour !', 'تم تحديث كلمة المرور!'),
      description: tr(
        'You are now signed in with your new password.',
        'Vous êtes maintenant connecté avec votre nouveau mot de passe.',
        'تم تسجيل دخولك الآن بكلمة المرور الجديدة.'
      ),
      type: 'success',
    });
    navigate('/profile', { replace: true });
  };

  const handleCancelRecovery = () => {
    clearPasswordRecovery();
    setRecoveryMode(false);
    setPassword('');
    setConfirmPassword('');
    navigate('/', { replace: true });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-[32px] overflow-hidden glass-panel shadow-2xl">
        {/* Left Atmospheric Obsidian Brand Panel */}
        <div className="lg:col-span-5 relative bg-[#090B10] text-white p-8 sm:p-10 flex flex-col justify-between overflow-hidden">
          <div className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#E84393]/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-emerald-500/15 blur-3xl" />
          <ZelligePattern position="bottom-right" opacity={0.1} className="w-60 h-60 text-white" />

          <div className="relative z-10">
            <LoopaLogo size={36} wordmarkClassName="text-white" />
            <h1 className="mt-8 font-display font-extrabold text-3xl sm:text-4xl tracking-[-0.03em] leading-tight">
              {t('heroTitle1')} <span className="text-loop-gradient">{t('heroTitle2')}</span>
            </h1>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              {tr(
                'Use what you need without buying it. Join Casablanca’s trusted peer-to-peer & shop rental ecosystem.',
                'Utilisez ce dont vous avez besoin sans l’acheter. Rejoignez l’écosystème marocain de location entre particuliers et boutiques.',
                'استعمل ما تحتاجه دون شرائه. انضم إلى منظومة الكراء الموثوقة بين الأفراد والمتاجر في المغرب.'
              )}
            </p>
          </div>

          <div className="relative z-10 mt-10 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">{tr('CIN Verified & Escrow Protected', 'Vérifié CIN & Protégé par Séquestre', 'موثق بالبطاقة الوطنية ومحمي بالضمان')}</p>
                <p className="text-xs text-slate-400">{tr('Deposits & payouts secured with 4-digit OTP handovers.', 'Cautions et paiements sécurisés par code OTP à 4 chiffres.', 'الودائع والمدفوعات مؤمّنة برمز التسليم OTP من 4 أرقام.')}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Leaf className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">{tr('Share More. Waste Less.', 'Partagez Plus. Gaspillez Moins.', 'شارك أكثر. أهدر أقل.')}</p>
                <p className="text-xs text-slate-400">{tr('Earn 8 LOOPA Points = 1 MAD on every completed rental.', 'Gagnez 8 Points LOOPA = 1 MAD à chaque location terminée.', 'اربح 8 نقاط LOOPA = 1 درهم عند كل عملية كراء مكتملة.')}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Frosted Glass Form Panel */}
        <div className="lg:col-span-7 p-6 sm:p-10 bg-white/70 dark:bg-[#11141D]/80">
          {user && !recoveryMode && !needsEmailConfirmation && (
            <div className="mb-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-slate-800 dark:text-slate-100 flex flex-wrap items-center justify-between gap-2">
              <span>
                {tr('Signed in as', 'Connecté en tant que', 'مسجل الدخول باسم')}{' '}
                <strong className="font-mono">{user.email}</strong>
              </span>
              <div className="flex items-center gap-2">
                <Link
                  to="/profile"
                  className="rounded-full bg-loop-gradient px-3.5 py-1.5 font-bold text-white shadow-sm"
                >
                  {tr('Open Profile', 'Ouvrir Profil', 'فتح الملف الشخصي')}
                </Link>
                <Link
                  to="/dashboard"
                  className="rounded-full glass-pill px-3.5 py-1.5 font-bold"
                >
                  {t('dashboard')}
                </Link>
              </div>
            </div>
          )}
          {verifiedBannerType && (
            <div className="mb-4 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
              <div>
                <p className="font-bold">
                  {verifiedBannerType === 'email_change'
                    ? tr('New email address confirmed!', 'Nouvelle adresse e-mail confirmée !', 'تم تأكيد البريد الإلكتروني الجديد!')
                    : verifiedBannerType === 'magiclink'
                      ? tr('Magic Link verified!', 'Lien magique vérifié !', 'تم التحقق عبر الرابط السحري!')
                      : tr('Email confirmed! Your LOOPA account is verified.', 'E-mail confirmé ! Votre compte LOOPA est vérifié.', 'تم تأكيد البريد الإلكتروني! حسابك في LOOPA موثق الآن.')}
                </p>
                <p className="opacity-90 mt-0.5">
                  {user
                    ? tr('Your session is active and synced.', 'Votre session est active et synchronisée.', 'جلستك نشطة ومحدثة الآن.')
                    : tr('You can now sign in below with your credentials.', 'Vous pouvez maintenant vous connecter ci-dessous.', 'يمكنك الآن تسجيل الدخول أدناه.')}
                </p>
              </div>
            </div>
          )}
          {magicLinkSentTo && !pendingConfirmEmail && !needsEmailConfirmation && (
            <div className="mb-4 rounded-2xl border border-[#E84393]/35 bg-[#E84393]/10 px-4 py-3 text-xs text-slate-800 dark:text-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="font-bold">
                  {tr(
                    `Magic Link sent to ${magicLinkSentTo}`,
                    `Lien magique envoyé à ${magicLinkSentTo}`,
                    `تم إرسال الرابط السحري إلى ${magicLinkSentTo}`
                  )}
                </p>
                <p className="opacity-85">
                  {tr(
                    'Open your inbox and click "Sign In to LOOPA" — you will be redirected back automatically.',
                    'Ouvrez votre boîte mail et cliquez sur « Sign In to LOOPA » — redirection automatique.',
                    'افتح بريدك واضغط على زر الدخول السريع ليتم توجيهك تلقائياً إلى لوحة التحكم.'
                  )}
                </p>
              </div>
              {(() => {
                const provider = getWebmailProvider(magicLinkSentTo);
                if (!provider) return null;
                return (
                  <a
                    href={provider.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-loop-gradient px-3.5 py-1.5 text-[11px] font-bold text-white shadow-sm hover:opacity-95"
                  >
                    <ExternalLink className="h-3 w-3" />
                    {tr(`Open ${provider.name}`, `Ouvrir ${provider.name}`, `فتح ${provider.name}`)}
                  </a>
                );
              })()}
            </div>
          )}
          {location.state?.from && (
            <div className="mb-4 rounded-2xl border border-[#E84393]/30 bg-[#E84393]/10 px-4 py-2.5 text-xs text-slate-800 dark:text-slate-100">
              {tr('Sign in or create an account to access', 'Connectez-vous ou créez un compte pour accéder à', 'سجّل الدخول أو أنشئ حساباً للوصول إلى')}{' '}
              <span className="font-mono font-semibold">{location.state.from}</span>.
            </div>
          )}
          {needsEmailConfirmation && user && !recoveryMode ? (
            <EmailConfirmationPanel
              mode="oauth"
              email={user.email || ''}
              userId={user.id}
              onVerified={async () => {
                await refreshProfile?.();
                navigate(isAdmin ? '/admin' : '/dashboard', { replace: true });
              }}
              onSignOut={async () => {
                await signOut?.();
                setPendingConfirmEmail('');
                navigate('/auth', { replace: true });
              }}
            />
          ) : pendingConfirmEmail && !recoveryMode ? (
            <EmailConfirmationPanel
              mode="signup"
              email={pendingConfirmEmail}
              onBack={() => {
                setPendingConfirmEmail('');
                setTab('signin');
              }}
            />
          ) : recoveryMode ? (
            <form onSubmit={handleCompleteRecovery} className="space-y-4 max-w-md">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E84393]/15 border border-[#E84393]/30 px-3 py-1 text-[11px] font-semibold text-[#E84393]">
                <Lock className="w-3.5 h-3.5" />
                {isInviteFlow
                  ? tr('Invitation Verified', 'Invitation Vérifiée', 'تم تأكيد الدعوة')
                  : tr('Recovery Link Verified', 'Lien de Récupération Vérifié', 'تم التحقق من رابط الاستعادة')}
              </div>
              <h2 className="font-display font-bold text-2xl">
                {isInviteFlow
                  ? tr('Complete Your Account', 'Finaliser Votre Compte', 'أكمل إعداد حسابك')
                  : tr('Set New Password', 'Nouveau Mot de Passe', 'تعيين كلمة مرور جديدة')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isInviteFlow
                  ? tr(
                      'Choose a strong password below to activate your invited LOOPA account.',
                      'Choisissez un mot de passe sécurisé pour activer votre compte invité LOOPA.',
                      'اختر كلمة مرور قوية لتفعيل حسابك المدعو على LOOPA.'
                    )
                  : tr(
                      'Enter your new password below to restore access to your LOOPA account.',
                      'Entrez votre nouveau mot de passe pour retrouver l’accès à votre compte LOOPA.',
                      'أدخل كلمة المرور الجديدة أدناه لاستعادة الوصول إلى حسابك على LOOPA.'
                    )}
              </p>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tr('New password (min 6)', 'Nouveau mot de passe (min 6)', 'كلمة المرور الجديدة (6 أحرف على الأقل)')}
                  className="loopa-input pe-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={tr('Confirm password', 'Confirmer le mot de passe', 'تأكيد كلمة المرور')}
                  className="loopa-input pe-10"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((s) => !s)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  aria-label="Toggle confirm password visibility"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-loop-gradient px-5 py-2.5 text-xs font-bold text-white shadow-glow disabled:opacity-50"
                >
                  {submitting
                    ? tr('Saving...', 'Enregistrement...', 'جاري الحفظ...')
                    : tr('Save New Password', 'Enregistrer le mot de passe', 'حفظ كلمة المرور الجديدة')}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCancelRecovery}
                  className="rounded-xl glass-pill border border-slate-200 dark:border-white/15 px-5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/25 disabled:opacity-50 transition-colors"
                >
                  {tr('Cancel', 'Annuler', 'إلغاء')}
                </button>
              </div>
            </form>
          ) : !forgotMode ? (
            <>
              {/* layoutId Animated Tabs */}
              <div className="inline-flex rounded-full p-1 bg-slate-200/70 dark:bg-white/5 border border-slate-200 dark:border-white/10 mb-6">
                {[
                  { id: 'signin', label: t('signInTab') },
                  { id: 'signup', label: t('createAccountTab') },
                ].map((tabItem) => (
                  <button
                    key={tabItem.id}
                    type="button"
                    onClick={() => setTab(tabItem.id)}
                    className={`relative px-5 py-2 rounded-full text-xs font-bold transition-colors ${
                      tab === tabItem.id ? 'text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab === tabItem.id && (
                      <motion.span
                        layoutId="authTabPill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-loop-gradient z-0"
                      />
                    )}
                    <span className="relative z-10">{tabItem.label}</span>
                  </button>
                ))}
              </div>

              {tab === 'signin' ? (
                <div className="space-y-4">
                  {renderGoogleOAuthBlock()}
                  <form onSubmit={handleSignIn} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">{tr('Email Address', 'Adresse E-mail', 'البريد الإلكتروني')}</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute start-3.5 top-3" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@loopa.ma"
                        className="loopa-input ps-10 pe-4"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1.5">{tr('Password', 'Mot de passe', 'كلمة المرور')}</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute start-3.5 top-3" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="loopa-input ps-10 pe-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="absolute end-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={handleSendMagicLink}
                      disabled={magicSending || submitting}
                      className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400 hover:underline disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {magicSending
                        ? tr('Sending Magic Link...', 'Envoi du lien...', 'جاري إرسال الرابط...')
                        : tr('Send Magic Link', 'Lien magique par e-mail', 'دخول بالرابط السحري')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setForgotMode(true)}
                      className="font-semibold text-[#E84393] hover:underline"
                    >
                      {t('forgotPassword')}
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || googleSubmitting}
                    className="w-full rounded-xl bg-loop-gradient py-3 text-sm font-bold text-white shadow-glow hover:opacity-95 disabled:opacity-50 transition-opacity"
                  >
                    {submitting ? tr('Signing In...', 'Connexion...', 'جاري الدخول...') : tr('Sign In to LOOPA', 'Se connecter à LOOPA', 'تسجيل الدخول إلى LOOPA')}
                  </button>
                  </form>
                </div>
              ) : (
                <div className="space-y-4">
                  {renderGoogleOAuthBlock()}
                  <form onSubmit={handleSignUp} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">{tr('Full Name', 'Nom Complet', 'الاسم الكامل')}</label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute start-3.5 top-3" />
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Youssef El Amrani"
                          className="loopa-input ps-10 pe-3"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1.5">{tr('Moroccan Phone (+212 / 06 / 07)', 'Téléphone (+212 / 06 / 07)', 'الهاتف المغربي (+212 / 06 / 07)')}</label>
                      <MoroccanPhoneInput
                        required
                        value={phone}
                        onChange={setPhone}
                        placeholder="06 12 34 56 78"
                        ariaLabel={tr('Moroccan Phone (+212 / 06 / 07)', 'Téléphone (+212 / 06 / 07)', 'الهاتف المغربي (+212 / 06 / 07)')}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">{tr('Email Address', 'Adresse E-mail', 'البريد الإلكتروني')}</label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute start-3.5 top-3" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@loopa.ma"
                          className="loopa-input ps-10 pe-3"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1.5">{tr('City', 'Ville', 'المدينة')}</label>
                      <ModernSelect
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        icon={MapPin}
                        ariaLabel={tr('City', 'Ville', 'المدينة')}
                        searchPlaceholder={tr('Search city...', 'Chercher une ville...', 'ابحث عن مدينة...')}
                        options={getCitySelectOptions(lang)}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1.5">{tr('Account Type', 'Type de Compte', 'نوع الحساب')}</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setAccountType('user')}
                        className={`rounded-xl p-3 text-start border text-xs transition-all ${
                          accountType === 'user'
                            ? 'border-[#E84393] bg-[#E84393]/10'
                            : 'border-slate-200 dark:border-white/10'
                        }`}
                      >
                        <p className="font-bold">{tr('Standard User', 'Utilisateur Standard', 'حساب شخصي')}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{tr('Renter & Owner modes', 'Modes Locataire & Propriétaire', 'وضع المكتري والمالك')}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAccountType('business')}
                        className={`rounded-xl p-3 text-start border text-xs transition-all ${
                          accountType === 'business'
                            ? 'border-[#F97316] bg-[#F97316]/10'
                            : 'border-slate-200 dark:border-white/10'
                        }`}
                      >
                        <p className="font-bold">{tr('LOOPA Business / Corporate', 'LOOPA Entreprise / Pro', 'LOOPA للأعمال والمتاجر')}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{tr('Shops, studios & universities', 'Boutiques, studios & universités', 'المتاجر، الاستوديوهات والجامعات')}</p>
                      </button>
                    </div>
                  </div>

                  {accountType === 'business' && (
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">{tr('Shop / Organization Name', 'Nom de la Boutique / Entreprise', 'اسم المتجر / المؤسسة')}</label>
                      <input
                        type="text"
                        required
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="Casa Pro Studio SARL"
                        className="loopa-input"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">{tr('Password', 'Mot de passe', 'كلمة المرور')}</label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={tr('Min 6 characters', 'Min 6 caractères', '6 أحرف على الأقل')}
                          className="loopa-input pe-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                          aria-label="Toggle password visibility"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">{tr('Confirm Password', 'Confirmer le Mot de Passe', 'تأكيد كلمة المرور')}</label>
                      <div className="relative">
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder={tr('Repeat password', 'Répéter le mot de passe', 'أعد كتابة كلمة المرور')}
                          className="loopa-input pe-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((s) => !s)}
                          className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                          aria-label="Toggle confirm password visibility"
                        >
                          {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5 accent-[#E84393]"
                    />
                    <span>
                      {tr(
                        'I accept LOOPA’s Terms of Service, 15% Commission Policy, and Escrow Protection Rules.',
                        'J’accepte les Conditions d’Utilisation, la Commission de 15% et les règles de Séquestre LOOPA.',
                        'أوافق على شروط خدمة LOOPA وسياسة العمولة 15% وقواعد حماية الضمان.'
                      )}
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting || googleSubmitting}
                    className="w-full rounded-xl bg-loop-gradient py-3 text-sm font-bold text-white shadow-glow hover:opacity-95 disabled:opacity-50 transition-opacity"
                  >
                    {submitting ? tr('Creating Account...', 'Création...', 'جاري إنشاء الحساب...') : tr('Create LOOPA Account', 'Créer mon compte LOOPA', 'إنشاء حساب LOOPA')}
                  </button>
                  </form>
                </div>
              )}
            </>
          ) : (
            <form onSubmit={handleForgotPassword} className="space-y-4 max-w-md">
              <h2 className="font-display font-bold text-2xl">{tr('Reset Password', 'Réinitialiser le Mot de Passe', 'استعادة كلمة المرور')}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tr('Enter the email registered on LOOPA and we’ll send a password recovery link.', 'Entrez votre e-mail LOOPA pour recevoir un lien de réinitialisation.', 'أدخل بريدك المسجل في LOOPA وسنرسل لك رابط الاستعادة.')}
              </p>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@loopa.ma"
                className="loopa-input"
              />
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-loop-gradient px-5 py-2.5 text-xs font-bold text-white"
                >
                  {submitting ? tr('Sending...', 'Envoi...', 'جاري الإرسال...') : tr('Send Reset Link', 'Envoyer le Lien', 'إرسال رابط الاستعادة')}
                </button>
                <button
                  type="button"
                  onClick={() => setForgotMode(false)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  {tr('Back to Sign In', 'Retour à la Connexion', 'العودة لتسجيل الدخول')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

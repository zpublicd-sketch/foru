import React from 'react';
import { Link } from 'react-router-dom';
import { Clock, Globe, Lock, LogOut, MessageCircle, Moon, ShieldAlert, Sun, Wrench } from 'lucide-react';
import { LoopaLogo } from './LoopaLogo';
import { ModernSelect } from './ModernSelect';
import { ZelligePattern } from './ZelligePattern';
import { BackgroundFlow } from './BackgroundFlow';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';

export function MaintenancePage() {
  const { lang, setLang, tr } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const { user, signOut } = useAuth();
  const { settings, whatsappUrl } = useSiteSettings();

  const localizedMessage =
    lang === 'ar'
      ? settings?.maintenance_message_ar || settings?.maintenance_message_en
      : lang === 'fr'
        ? settings?.maintenance_message_fr || settings?.maintenance_message_en
        : settings?.maintenance_message_en;

  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-hidden bg-[#FAFAFA] dark:bg-[#090B10] text-[#0F172A] dark:text-slate-100 transition-colors duration-300">
      <BackgroundFlow />

      {/* Minimal Top Bar: keep consistent LTR order across EN / FR / AR */}
      <header dir="ltr" className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 flex items-center justify-between gap-3">
        <LoopaLogo size={28} showWordmark wordmarkClassName="text-lg sm:text-xl" />

        <div className="flex items-center gap-2">
          <ModernSelect
            variant="pill"
            icon={Globe}
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            searchable={false}
            menuMinWidth={150}
            ariaLabel="Language switcher (EN / FR / AR)"
            options={[
              { value: 'en', shortLabel: 'EN', label: 'EN • English' },
              { value: 'fr', shortLabel: 'FR', label: 'FR • Français' },
              { value: 'ar', shortLabel: 'AR', label: 'AR • العربية' },
            ]}
          />

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle Light/Dark theme"
            className="p-2 rounded-full glass-pill text-slate-700 dark:text-slate-200 hover:text-[#E84393] transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>
        </div>
      </header>

      {/* Main Centered Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10">
        <div className="relative w-full max-w-xl rounded-[32px] glass-panel p-7 sm:p-10 text-center space-y-6 overflow-hidden">
          <ZelligePattern position="top-right" opacity={0.07} className="w-52 h-52 text-[#E84393] dark:text-amber-300" />

          <div className="relative z-10 flex flex-col items-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#E84393]/20 to-[#F97316]/20 border border-[#E84393]/35 flex items-center justify-center shadow-glow">
              <Wrench className="w-7 h-7 text-[#E84393]" />
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-3.5 py-1 text-[11px] font-mono font-bold uppercase text-amber-600 dark:text-amber-300">
              <ShieldAlert className="w-3.5 h-3.5" />
              {tr('Scheduled Maintenance', 'Maintenance en Cours', 'صيانة مجدولة جارية')}
            </span>

            <h1 className="font-display font-extrabold text-2xl sm:text-4xl tracking-[-0.02em] text-slate-900 dark:text-white">
              {tr(
                'We Are Upgrading LOOPA',
                'Nous Améliorons LOOPA',
                'نحن نقوم بتحديث LOOPA'
              )}
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-md">
              {localizedMessage}
            </p>

            {settings?.estimated_return && (
              <div className="inline-flex items-center gap-2 rounded-2xl bg-slate-100/90 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-4 py-2.5 text-xs font-mono">
                <Clock className="w-4 h-4 text-[#F97316] shrink-0" />
                <span className="text-slate-500 dark:text-slate-400">
                  {tr('Estimated return:', 'Retour estimé :', 'العودة المتوقعة:')}
                </span>
                <strong className="text-slate-900 dark:text-white">{settings.estimated_return}</strong>
              </div>
            )}

            {user && (
              <div className="pt-2 flex flex-col items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <p>
                  {tr('Signed in as', 'Connecté en tant que', 'مسجل الدخول بـ')}{' '}
                  <span className="font-mono text-slate-800 dark:text-slate-200">{user.email}</span>
                </p>
                <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                  {tr(
                    'Only Admin accounts can bypass Maintenance Mode.',
                    'Seuls les comptes Admin peuvent contourner le mode maintenance.',
                    'فقط حسابات الإدارة يمكنها تخطي وضع الصيانة.'
                  )}
                </p>
                <button
                  type="button"
                  onClick={signOut}
                  className="inline-flex items-center gap-1.5 rounded-full glass-pill px-4 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/10"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {tr('Sign Out / Switch Account', 'Déconnexion / Changer de compte', 'تسجيل الخروج / تبديل الحساب')}
                </button>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Subtle Footer with Support WhatsApp & Admin Sign In link */}
      <footer className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 pb-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="font-mono">loopa.ma • {tr('Casablanca, Morocco', 'Casablanca, Maroc', 'الدار البيضاء، المغرب')}</span>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-emerald-500 hover:underline font-semibold"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>{tr('WhatsApp Support', 'Support WhatsApp', 'دعم واتساب')}</span>
          </a>
        </div>

        <Link
          to="/auth"
          className="inline-flex items-center gap-1.5 rounded-full glass-pill px-3.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-[#E84393] hover:border-[#E84393]/40 transition-colors"
        >
          <Lock className="w-3 h-3" />
          {tr('Admin Sign In', 'Connexion Admin', 'دخول الإدارة')}
        </Link>
      </footer>
    </div>
  );
}

import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LayoutGroup, motion } from 'framer-motion';
import {
  Bell,
  Compass,
  Home,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  Plus,
  PlusCircle,
  ShieldAlert,
  Sun,
  User,
} from 'lucide-react';
import { LoopaLogo } from './LoopaLogo';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../hooks/useNotifications';
import { useRealtimeBookings } from '../../hooks/useRealtimeBookings';
import { useScrollVisibility } from '../../hooks/useScrollVisibility';

export function GlassNavbar({ visible: controlledVisible }) {
  const { pathname } = useLocation();
  const { isDark, toggleTheme } = useTheme();
  const { lang, setLang, t, tr } = useLanguage();
  const { user, profile, isAdmin, signOut } = useAuth();
  const { notifications, unreadCount } = useNotifications(user?.id, 'navbar');
  const adminAlertCount = notifications.filter(
    (n) => !n.is_read && (['kyc', 'dispute'].includes(n.type) || n.link === '/admin')
  ).length;
  const bellCount = isAdmin ? adminAlertCount : unreadCount;
  const { bookings } = useRealtimeBookings({
    userId: !isAdmin && user?.id ? user.id : null,
    scope: 'navbar',
  });
  const { visible: hookVisible } = useScrollVisibility(pathname, {
    enabled: typeof controlledVisible !== 'boolean',
  });
  const visible = typeof controlledVisible === 'boolean' ? controlledVisible : hookVisible;

  const activeLoopsCount =
    !isAdmin && user?.id
      ? bookings.filter((b) =>
          ['confirmed', 'handover_verified', 'active', 'return_verified'].includes(b.status)
        ).length
      : 0;

  const navLinks = isAdmin
    ? [
        { to: '/admin', label: tr('Admin Dashboard', 'Tableau Admin', 'لوحة الإدارة'), match: (p) => p === '/admin' },
        { to: '/profile', label: t('profile'), match: (p) => p === '/profile' },
      ]
    : [
        { to: '/', label: t('home'), match: (p) => p === '/' },
        { to: '/marketplace', label: t('marketplace'), match: (p) => p === '/marketplace' || p.startsWith('/items/') },
        { to: '/packs', label: t('packs'), match: (p) => p === '/packs' || p === '/subscriptions' },
        ...(user
          ? [
              {
                to: '/dashboard',
                label: t('dashboard'),
                badge: activeLoopsCount,
                match: (p) => ['/dashboard', '/wallet', '/business'].includes(p),
              },
            ]
          : []),
      ];

  const isListItemActive = pathname === '/list-item' || pathname.startsWith('/edit-item/');

  const mobileLinks = isAdmin
    ? [
        { to: '/admin', label: t('admin'), icon: ShieldAlert, match: (p) => p === '/admin' },
        { to: '/profile', label: t('profile'), icon: User, match: (p) => p === '/profile' },
      ]
    : [
        { to: '/', label: t('home'), icon: Home, match: (p) => p === '/' },
        { to: '/marketplace', label: t('explore'), icon: Compass, match: (p) => p === '/marketplace' || p.startsWith('/items/') },
        { to: '/packs', label: t('packs'), icon: Package, match: (p) => p === '/packs' || p === '/subscriptions' },
        { to: '/list-item', label: t('listItem'), icon: PlusCircle, match: (p) => p === '/list-item' || p.startsWith('/edit-item/') },
        {
          to: user ? '/dashboard' : '/auth',
          label: user ? t('dashboard') : t('signIn'),
          icon: user ? LayoutDashboard : User,
          badge: user ? activeLoopsCount : 0,
          match: (p) => (user ? ['/dashboard', '/wallet', '/business', '/profile', '/verify'].includes(p) : p === '/auth'),
        },
      ];

  return (
    <>
      {/* Adaptive Header: floating frosted pill at sm+ (100% width on < sm), full nav from md+ */}
      <header
        className={`fixed top-0 inset-x-0 z-50 px-0 pt-0 sm:px-4 lg:px-6 sm:pt-3 pointer-events-none transition-all duration-300 ease-out ${
          visible ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0'
        }`}
      >
        <div
          className="mx-auto pointer-events-auto w-full max-w-7xl px-3.5 lg:px-6 h-[56px] rounded-none sm:rounded-full bg-white/60 dark:bg-[#11141D]/50 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_12px_40px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.45)] flex items-center justify-between gap-2 lg:gap-4"
        >
          <Link to={isAdmin ? '/admin' : '/'} className="shrink-0">
            <LoopaLogo size={26} showWordmark wordmarkClassName="text-base lg:text-xl" />
          </Link>

          <LayoutGroup id="desktop-nav">
            <nav className="hidden md:flex items-center gap-0.5 lg:gap-1.5 shrink-0" aria-label="Primary navigation">
              {navLinks.map((link) => {
                const active = link.match(pathname);
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    aria-current={active ? 'page' : undefined}
                    className={`relative inline-flex items-center gap-1 lg:gap-1.5 px-2 lg:px-3.5 py-1.5 rounded-xl text-[11px] lg:text-xs transition-all duration-200 whitespace-nowrap ${
                      active
                        ? 'font-bold text-[#E84393] dark:text-white'
                        : 'font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.07]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="navActivePill"
                        transition={{ type: 'spring', stiffness: 320, damping: 30, mass: 0.85 }}
                        className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#E84393]/15 to-[#F97316]/15 dark:from-[#E84393]/20 dark:to-[#F97316]/20 z-0"
                      >
                        <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-5 h-[2.5px] rounded-full bg-loop-gradient shadow-glow" />
                      </motion.span>
                    )}
                    <span className="relative z-10">{link.label}</span>
                    {link.badge > 0 && (
                      <span className="relative z-10 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full bg-loop-gradient text-[10px] font-mono font-extrabold text-white shadow-glow ring-1 ring-white/30">
                        {link.badge}
                      </span>
                    )}
                  </Link>
                );
              })}

              {!isAdmin && (
                <Link
                  to="/list-item"
                  aria-current={isListItemActive ? 'page' : undefined}
                  className={`relative ms-0.5 lg:ms-1 inline-flex items-center gap-1 rounded-xl px-2 lg:px-3.5 py-1.5 text-[11px] lg:text-xs font-bold transition-all duration-200 whitespace-nowrap ${
                    isListItemActive
                      ? 'text-[#E84393] dark:text-white'
                      : 'bg-[#E84393]/10 text-[#E84393] dark:text-rose-300 hover:bg-[#E84393]/25 hover:text-[#D63384] dark:hover:text-white hover:shadow-[0_0_16px_rgba(232,67,147,0.28)]'
                  }`}
                >
                  {isListItemActive && (
                    <motion.span
                      layoutId="navActivePill"
                      transition={{ type: 'spring', stiffness: 320, damping: 30, mass: 0.85 }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#E84393]/15 to-[#F97316]/15 dark:from-[#E84393]/20 dark:to-[#F97316]/20 z-0"
                    >
                      <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-5 h-[2.5px] rounded-full bg-loop-gradient shadow-glow" />
                    </motion.span>
                  )}
                  <Plus className="relative z-10 w-3.5 h-3.5" />
                  <span className="relative z-10">{t('listItem')}</span>
                </Link>
              )}
            </nav>
          </LayoutGroup>

          <div className="flex items-center gap-1 sm:gap-1.5 lg:gap-2 shrink-0">
            {/* Segmented EN | FR | ع Switcher + Separate Theme Button */}
            <div
              role="group"
              aria-label="Language switcher (EN / FR / AR)"
              className="inline-flex items-center rounded-full p-0.5 bg-slate-900/[0.06] dark:bg-white/[0.08] shrink-0"
            >
              {[
                { code: 'en', label: 'EN' },
                { code: 'fr', label: 'FR' },
                { code: 'ar', label: 'AR' },
              ].map((opt) => {
                const isSelected = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLang(opt.code)}
                    aria-pressed={isSelected}
                    className={`px-2 py-1 rounded-full text-[10px] sm:text-[11px] font-mono font-bold transition-colors duration-200 ${
                      isSelected
                        ? 'bg-loop-gradient text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle Light/Dark theme"
              title="Toggle Light/Dark theme"
              className="p-2 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/15 hover:text-[#E84393] dark:hover:text-white transition-colors duration-200 shrink-0"
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-700" />}
            </button>

            {user ? (
              <>
                <Link
                  to={isAdmin ? '/admin' : '/dashboard?tab=notifications'}
                  className="relative p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 transition-colors shrink-0"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {bellCount > 0 && (
                    <span className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-[#E84393]" />
                  )}
                </Link>
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-2 rounded-full p-1 sm:ps-1.5 sm:pe-3 sm:py-1 bg-slate-900/[0.06] dark:bg-white/10 text-xs font-semibold text-slate-800 dark:text-white shrink-0"
                >
                  {profile?.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt={profile.full_name || 'Profile'}
                      className="w-6 h-6 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-loop-gradient text-white flex items-center justify-center text-[11px] font-bold shrink-0">
                      {(profile?.full_name || user.email || 'L')[0].toUpperCase()}
                    </span>
                  )}
                  <span className="hidden lg:inline max-w-[90px] truncate">
                    {profile?.full_name?.split(' ')[0] || 'Account'}
                  </span>
                </Link>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={signOut}
                    aria-label={tr('Sign Out', 'Déconnexion', 'تسجيل الخروج')}
                    title={tr('Sign Out', 'Déconnexion', 'تسجيل الخروج')}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 bg-rose-500/15 text-rose-400 hover:bg-rose-500 hover:text-white text-[11px] font-bold transition-colors shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden lg:inline">{tr('Sign Out', 'Déconnexion', 'خروج')}</span>
                  </button>
                )}
              </>
            ) : (
              /* Single Primary Auth CTA on md+ (bottom dock has Sign In on < md) */
              <Link
                to="/auth?tab=signup"
                className="btn-loop-primary hidden md:inline-flex items-center whitespace-nowrap shrink-0 px-3 lg:px-4 py-1.5 rounded-full text-[11px] lg:text-xs font-semibold text-white bg-loop-gradient shadow-glow"
              >
                {t('getStarted')}
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Dock (< md / < 768px): 100% width on < sm, matching pill width on sm..md */}
      <div className="md:hidden fixed bottom-0 sm:bottom-3 inset-x-0 z-50 px-0 sm:px-4 pointer-events-none flex justify-center">
        <LayoutGroup id="mobile-nav">
          <nav
            aria-label="Mobile dock"
            className={`pointer-events-auto w-full max-w-7xl flex items-center justify-around sm:justify-evenly gap-1 sm:gap-2 rounded-none sm:rounded-full px-2 sm:px-6 py-1.5 bg-white/65 dark:bg-[#11141D]/50 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_-8px_30px_rgba(15,23,42,0.12)] sm:shadow-[0_12px_40px_rgba(15,23,42,0.16)] dark:shadow-[0_-8px_30px_rgba(0,0,0,0.45)] sm:dark:shadow-[0_12px_40px_rgba(0,0,0,0.5)] transition-all duration-300 ease-out ${
              visible ? 'translate-y-0 opacity-100' : 'translate-y-[150%] opacity-0 pointer-events-none'
            }`}
          >
            {mobileLinks.map((m) => {
              const Icon = m.icon;
              const active = m.match(pathname);
              return (
                  <Link
                    key={m.to}
                    to={m.to}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex flex-col items-center gap-0.5 px-2.5 sm:px-5 py-1.5 rounded-xl text-[10px] transition-colors duration-200 shrink-0 ${
                      active
                        ? 'font-bold text-[#E84393] dark:text-white'
                        : 'font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="mobileNavActivePill"
                        transition={{ type: 'spring', stiffness: 320, damping: 30, mass: 0.85 }}
                        className="absolute inset-0 rounded-xl bg-gradient-to-b from-[#E84393]/15 to-[#F97316]/10 dark:from-white/[0.12] dark:to-white/[0.05] z-0"
                      >
                        <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-5 h-[2.5px] rounded-full bg-loop-gradient shadow-glow" />
                      </motion.span>
                    )}
                    <div className={`relative z-10 ${active ? 'text-[#E84393] dark:text-[#F97316]' : ''}`}>
                      <Icon className="w-4 h-4" />
                      {m.badge > 0 && (
                        <span className="absolute -top-1.5 -end-2 min-w-[14px] h-[14px] px-1 rounded-full bg-loop-gradient text-[9px] font-mono font-bold text-white flex items-center justify-center ring-1 ring-white/40">
                          {m.badge}
                        </span>
                      )}
                    </div>
                    <span className="relative z-10 truncate max-w-[56px]">{m.label}</span>
                  </Link>
              );
            })}
          </nav>
        </LayoutGroup>
      </div>
    </>
  );
}

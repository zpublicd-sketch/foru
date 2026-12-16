import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  Bell,
  Bookmark,
  Building2,
  Clock,
  Layers,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useNotifications } from '../../hooks/useNotifications';
import { useUserChatInbox } from '../../hooks/useUserChatInbox';

function useHubLinks(scope = 'sidebar') {
  const { user, profile } = useAuth();
  const { t, tr } = useLanguage();
  const { unreadCount } = useNotifications(user?.id, scope);
  const { totalUnread: unreadMessagesCount } = useUserChatInbox(user?.id, scope);
  const showBusiness = profile?.role === 'business' || profile?.account_mode === 'business';
  return [
    { key: 'active-loops', to: '/dashboard?tab=active-loops', label: t('activeLoops'), icon: Activity },
    {
      key: 'messages',
      to: '/dashboard?tab=messages',
      label: tr('Messages', 'Messages', 'المحادثات'),
      icon: MessageSquare,
      badge: unreadMessagesCount,
      alertDot: unreadMessagesCount > 0,
    },
    { key: 'notifications', to: '/dashboard?tab=notifications', label: t('notifications'), icon: Bell, badge: unreadCount },
    { key: 'listings', to: '/dashboard?tab=listings', label: t('myListings'), icon: Layers },
    { key: 'saved', to: '/dashboard?tab=saved', label: tr('Saved Items', 'Favoris', 'المحفوظات'), icon: Bookmark },
    { key: 'history', to: '/dashboard?tab=history', label: t('requestsHistory'), icon: Clock },
    { key: 'wallet', to: '/dashboard?tab=wallet', label: t('walletPayouts'), icon: Wallet },
    ...(showBusiness ? [{ key: 'business', to: '/business', label: tr('Business & Analytics', 'Business & Stats', 'إدارة الأعمال'), icon: Building2 }] : []),
    { key: 'profile', to: '/profile', label: tr('Edit Profile', 'Modifier Profil', 'تعديل الحساب'), icon: User },
    { key: 'verify', to: '/verify', label: tr('Verify Account', 'Vérifier Compte', 'توثيق الحساب'), icon: ShieldCheck },
  ];
}

function isHubLinkActive(navKey, pathname, currentTab) {
  if (navKey === 'business') return pathname === '/business';
  if (navKey === 'profile') return pathname === '/profile';
  if (navKey === 'verify') return pathname === '/verify';
  if (navKey === 'wallet' && pathname === '/wallet') return true;
  if (pathname === '/dashboard') {
    const normalized = ['active-loops', 'messages', 'listings', 'saved', 'history', 'wallet', 'notifications'].includes(currentTab)
      ? currentTab
      : 'active-loops';
    return normalized === navKey;
  }
  return false;
}

export function HubSidebar() {
  const { pathname, search } = useLocation();
  const { tr } = useLanguage();
  const currentTab = new URLSearchParams(search).get('tab') || 'active-loops';
  const links = useHubLinks('hub-sidebar');
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={`hidden lg:flex flex-col glass-panel rounded-3xl p-3 shrink-0 transition-all duration-300 self-start sticky top-24 ${
        collapsed ? 'w-[72px]' : 'w-56'
      }`}
    >
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-2 py-1.5">
          {!collapsed && <span className="text-[11px] font-mono uppercase text-slate-400">{tr('My Hub', 'Mon Espace', 'حسابي')}</span>}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500"
            aria-label="Toggle hub sidebar"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4 rtl-flip" /> : <PanelLeftClose className="w-4 h-4 rtl-flip" />}
          </button>
        </div>

        {links.map((nav) => {
          const Icon = nav.icon;
          const active = isHubLinkActive(nav.key, pathname, currentTab);
          return (
            <Link
              key={nav.key}
              to={nav.to}
              className={`relative flex items-center gap-3 px-3 py-2.5 rounded-2xl text-xs font-semibold transition-colors ${
                active
                  ? 'text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="hubSidebarActive"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-2xl bg-loop-gradient z-0 shadow-sm"
                />
              )}
              <Icon className={`relative z-10 w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#E84393]'}`} />
              {!collapsed && <span className="relative z-10 flex-1 truncate">{nav.label}</span>}
              {!collapsed && nav.alertDot && (
                <span className="relative z-10 flex h-2 w-2 shrink-0">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      active ? 'bg-white' : 'bg-[#E84393]'
                    }`}
                  />
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      active ? 'bg-white' : 'bg-[#E84393]'
                    }`}
                  />
                </span>
              )}
              {!collapsed && nav.badge > 0 && (
                <span
                  className={`relative z-10 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-mono font-bold ${
                    active ? 'bg-white/25 text-white' : 'bg-[#E84393]/20 text-[#E84393]'
                  }`}
                >
                  {nav.badge}
                </span>
              )}
              {collapsed && nav.badge > 0 && (
                <span
                  className={`relative z-10 w-2 h-2 rounded-full shrink-0 ${
                    active ? 'bg-white' : 'bg-[#E84393]'
                  }`}
                />
              )}
            </Link>
          );
        })}
      </div>
    </aside>
  );
}

export function HubMobileTabs() {
  const { pathname, search } = useLocation();
  const currentTab = new URLSearchParams(search).get('tab') || 'active-loops';
  const links = useHubLinks('hub-mobile');

  return (
    <div className="lg:hidden flex gap-2 overflow-x-auto pb-4 no-scrollbar">
      {links.map((nav) => {
        const Icon = nav.icon;
        const active = isHubLinkActive(nav.key, pathname, currentTab);
        return (
          <Link
            key={nav.key}
            to={nav.to}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              active
                ? 'bg-loop-gradient text-white shadow-sm'
                : 'glass-pill text-slate-600 dark:text-slate-300'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{nav.label}</span>
            {nav.alertDot && (
              <span className="relative flex h-2 w-2 shrink-0">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    active ? 'bg-white' : 'bg-[#E84393]'
                  }`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    active ? 'bg-white' : 'bg-[#E84393]'
                  }`}
                />
              </span>
            )}
            {nav.badge > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                  active ? 'bg-white/25 text-white' : 'bg-[#E84393]/20 text-[#E84393]'
                }`}
              >
                {nav.badge}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

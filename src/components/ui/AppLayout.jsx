import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertTriangle, Lock, MessageCircle, Sparkles } from 'lucide-react';
import { GlassNavbar } from './GlassNavbar';
import { BackgroundFlow } from './BackgroundFlow';
import { HubMobileTabs, HubSidebar } from './HubSidebar';
import { LoopaLogo } from './LoopaLogo';

const LoopaAIConcierge = lazy(() =>
  import('./LoopaAIConcierge').then((m) => ({ default: m.LoopaAIConcierge }))
);
import { TopProgressBar } from './PageLoader';
import { useAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useUI } from '../../context/UIContext';
import { useLanguage } from '../../context/LanguageContext';
import { useScrollVisibility } from '../../hooks/useScrollVisibility';

export function AppLayout({ children }) {
  const [navLoading, setNavLoading] = useState(false);
  const { user, isConfigured, isAdmin, loading: authLoading } = useAuth();
  const { maintenanceMode, whatsappUrl, aiEnabled } = useSiteSettings();
  const { aiOpen, openAI, closeAI } = useUI();
  const { tr } = useLanguage();
  const { pathname } = useLocation();
  const { visible: chromeVisible } = useScrollVisibility(pathname);
  const showHubSidebar = Boolean(user && !isAdmin && ['/dashboard', '/wallet', '/business', '/profile', '/verify'].includes(pathname));

  useEffect(() => {
    setNavLoading(true);
    const id = setTimeout(() => setNavLoading(false), 260);
    return () => clearTimeout(id);
  }, [pathname]);

  return (
    <div className="relative min-h-screen flex flex-col bg-[#FAFAFA] dark:bg-[#090B10] text-[#0F172A] dark:text-slate-100 transition-colors duration-300">
      <BackgroundFlow />
      <TopProgressBar active={navLoading || authLoading} />
      <GlassNavbar visible={chromeVisible} />

      <main className="relative z-10 flex-1 pt-24 sm:pt-28 pb-24 md:pb-12">
        {isAdmin && maintenanceMode && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-5">
            <div className="rounded-2xl border border-amber-500/45 bg-amber-500/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200 shadow-sm">
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="font-semibold">
                  {tr(
                    'Maintenance Mode is ACTIVE — Website is currently locked for non-admin users.',
                    'Mode Maintenance ACTIF — Le site est actuellement verrouillé pour les utilisateurs non-administrateurs.',
                    'وضع الصيانة مُفعّل — الموقع مقفل حالياً لغير المشرفين.'
                  )}
                </span>
              </div>
              {pathname !== '/admin' && (
                <Link
                  to="/admin"
                  className="rounded-full bg-amber-500 px-3.5 py-1 text-[11px] font-bold text-white hover:bg-amber-600 transition-colors"
                >
                  {tr('Manage in Admin', 'Gérer dans Admin', 'إدارة من لوحة التحكم')}
                </Link>
              )}
            </div>
          </div>
        )}
        {!isConfigured && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-6">
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-200">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>
                  <strong>Supabase environment not detected:</strong> Add{' '}
                  <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                  <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> to your <code className="font-mono">.env</code>{' '}
                  file and run the SQL migrations in <code className="font-mono">supabase/migrations/</code> to connect live database & Realtime sync.
                </span>
              </div>
              <Link to="/profile" className="font-semibold underline hover:no-underline">
                Setup & Support
              </Link>
            </div>
          </div>
        )}
        {showHubSidebar ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col lg:flex-row gap-6">
            <HubSidebar />
            <div className="flex-1 min-w-0">
              <HubMobileTabs />
              {children}
            </div>
          </div>
        ) : (
          children
        )}
      </main>

      {/* Clean Footer */}
      <footer className="relative z-[5] border-t border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-[#0D1017]/80 backdrop-blur-xl pb-24 lg:pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2">
            <LoopaLogo size={30} />
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
              {tr(
                'Don’t Buy It. Loop It. — Use What You Need Without Buying It.',
                'N’achetez plus. Louez-le. — Utilisez ce dont vous avez besoin sans l’acheter.'
              )}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md">
              {tr(
                'Share More. Waste Less. Casablanca & major Moroccan cities’ peer-to-peer and partner shop smart rental ecosystem.',
                'Partagez Plus. Gaspillez Moins. L’écosystème marocain de location intelligente entre particuliers et boutiques partenaires.'
              )}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono text-slate-500 dark:text-slate-400">
              <span>loopa.ma</span>
              <span>{tr('Casablanca, Morocco', 'Casablanca, Maroc')}</span>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-emerald-500 hover:underline font-sans font-semibold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{tr('WhatsApp Support', 'Support WhatsApp', 'دعم واتساب')}</span>
              </a>
            </div>
          </div>

          {isAdmin ? (
            <div className="md:col-span-2">
              <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-3">
                {tr('Admin Workspace', 'Espace Admin')}
              </h4>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <li><Link to="/admin" className="hover:text-[#E84393]">{tr('Admin Control Center', 'Centre de Contrôle Admin')}</Link></li>
                <li><Link to="/marketplace" className="hover:text-[#E84393]">{tr('Marketplace Moderation', 'Modération Marketplace')}</Link></li>
                <li><Link to="/profile" className="hover:text-[#E84393]">{tr('Admin Profile & Sign Out', 'Profil Admin & Déconnexion')}</Link></li>
              </ul>
            </div>
          ) : (
            <>
              <div>
                <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-3">{tr('Platform', 'Plateforme')}</h4>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <li><Link to="/marketplace" className="hover:text-[#E84393]">{tr('Smart Marketplace', 'Marketplace Intelligente')}</Link></li>
                  <li><Link to="/packs" className="hover:text-[#E84393]">{tr('Subscription Packs', 'Packs d’Abonnement')}</Link></li>
                  <li><Link to="/list-item" className="hover:text-[#E84393]">{tr('List an Item', 'Publier un Article')}</Link></li>
                  <li><Link to="/business" className="hover:text-[#E84393]">LOOPA Business</Link></li>
                </ul>
              </div>

              <div>
                <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-3">{tr('Account & Trust', 'Compte & Confiance')}</h4>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <li><Link to="/dashboard" className="hover:text-[#E84393]">{tr('User Dashboard', 'Tableau de Bord')}</Link></li>
                  <li><Link to="/dashboard?tab=wallet" className="hover:text-[#E84393]">{tr('Wallet & Eco Impact', 'Portefeuille & Éco-Impact')}</Link></li>
                  <li><Link to="/dashboard?tab=active-loops" className="hover:text-[#E84393]">{tr('OTP Handover & Tracking', 'Suivi & Remise OTP')}</Link></li>
                  <li><Link to="/verify" className="hover:text-[#E84393]">{tr('CIN Verification', 'Vérification CIN', 'توثيق البطاقة الوطنية')}</Link></li>
                </ul>
              </div>
            </>
          )}
        </div>
      </footer>

      {!isAdmin && aiEnabled && !aiOpen && (
        <button
          type="button"
          onClick={openAI}
          aria-label="Open LOOPA AI Concierge"
          title="LOOPA AI Concierge (⌘K)"
          className={`fixed bottom-20 md:bottom-6 end-4 sm:end-6 z-40 inline-flex items-center justify-center w-12 h-12 rounded-full bg-loop-gradient text-white shadow-glow hover:brightness-110 hover:shadow-[0_0_28px_rgba(232,67,147,0.6)] active:brightness-95 transition-[transform,opacity,filter,box-shadow] duration-300 ease-out ${
            chromeVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-28 scale-90 opacity-0 pointer-events-none'
          }`}
        >
          <Sparkles className="w-5 h-5" />
        </button>
      )}
      {!isAdmin && aiEnabled && aiOpen && (
        <Suspense fallback={null}>
          <LoopaAIConcierge open={aiOpen} onClose={closeAI} />
        </Suspense>
      )}
    </div>
  );
}

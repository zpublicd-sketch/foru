import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FavoritesProvider } from './context/FavoritesContext';
import { SiteSettingsProvider, useSiteSettings } from './context/SiteSettingsContext';
import { UIProvider } from './context/UIContext';
import { AppLayout } from './components/ui/AppLayout';
import { AccountStatusGuard } from './components/security/AccountStatusGuard';
import { DelayedPageLoader, PageLoader } from './components/ui/PageLoader';

const MaintenancePage = lazy(() =>
  import('./components/ui/MaintenancePage').then((m) => ({ default: m.MaintenancePage }))
);

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch() {
    dismissInitialPreloader();
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090B10] text-white flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-3xl border border-rose-500/30 bg-[#171A23] p-6 space-y-3">
            <p className="text-xs font-mono uppercase text-rose-400">LOOPA Runtime Recovery</p>
            <h1 className="font-display font-bold text-xl">Something went wrong rendering this page</h1>
            <pre className="text-xs font-mono text-rose-200 bg-black/40 p-3 rounded-xl overflow-auto max-h-48">
              {this.state.error?.message || String(this.state.error)}
            </pre>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.href = '/';
              }}
              className="rounded-full bg-loop-gradient px-5 py-2 text-xs font-bold text-white"
            >
              Return Home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const MarketplacePage = lazy(() => import('./pages/MarketplacePage').then((m) => ({ default: m.MarketplacePage })));
const ItemDetailPage = lazy(() => import('./pages/ItemDetailPage').then((m) => ({ default: m.ItemDetailPage })));
const ListItemPage = lazy(() => import('./pages/ListItemPage').then((m) => ({ default: m.ListItemPage })));
const SubscriptionsPage = lazy(() => import('./pages/SubscriptionsPage').then((m) => ({ default: m.SubscriptionsPage })));
const WalletPage = lazy(() => import('./pages/WalletPage').then((m) => ({ default: m.WalletPage })));
const BusinessDashboardPage = lazy(() =>
  import('./pages/BusinessDashboardPage').then((m) => ({ default: m.BusinessDashboardPage }))
);
const ProfileSupportPage = lazy(() =>
  import('./pages/ProfileSupportPage').then((m) => ({ default: m.ProfileSupportPage }))
);
const VerifyKycPage = lazy(() =>
  import('./pages/VerifyKycPage').then((m) => ({ default: m.VerifyKycPage }))
);
const PublicProfilePage = lazy(() =>
  import('./pages/PublicProfilePage').then((m) => ({ default: m.PublicProfilePage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const GroupInvitePage = lazy(() =>
  import('./pages/GroupInvitePage').then((m) => ({ default: m.GroupInvitePage }))
);
const AccountSuspendedPage = lazy(() =>
  import('./pages/AccountSuspendedPage').then((m) => ({ default: m.AccountSuspendedPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

function ProtectedRoute({ children, requireAdmin = false, userOnly = false }) {
  const { user, isAdmin, loading, voluntarySignOut, needsEmailConfirmation } = useAuth();
  const location = useLocation();
  if (!loading && !user) {
    return (
      <Navigate
        to="/auth"
        replace
        state={voluntarySignOut ? null : { from: `${location.pathname}${location.search}` }}
      />
    );
  }
  if (!loading && needsEmailConfirmation) {
    return <Navigate to="/auth?confirm=email" replace />;
  }
  if (!loading && requireAdmin && !isAdmin) return <Navigate to="/dashboard" replace />;
  if (!loading && userOnly && isAdmin) return <Navigate to="/admin" replace />;
  if (loading) {
    return <PageLoader label="Verifying LOOPA session..." />;
  }
  return children;
}

function NonAdminRoute({ children }) {
  const { isAdmin, loading } = useAuth();
  if (!loading && isAdmin) return <Navigate to="/admin" replace />;
  return children;
}

function LegacyActiveLoopsRedirect() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  params.set('tab', 'active-loops');
  return <Navigate to={`/dashboard?${params.toString()}`} replace />;
}

function LegacyItemRedirect() {
  const { pathname } = useLocation();
  const id = pathname.split('/').pop();
  return <Navigate to={`/items/${id}`} replace />;
}

function AnimatedRoutes({ onRouteReady }) {
  const location = useLocation();
  const prefersReduced = useReducedMotion();
  const [hasBooted, setHasBooted] = useState(false);

  useEffect(() => {
    onRouteReady?.();
    setHasBooted(true);
  }, [onRouteReady]);

  return (
    <AnimatePresence
      mode="wait"
      initial={false}
      onExitComplete={() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' })}
    >
      <motion.div
        key={location.pathname}
        initial={prefersReduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      >
        <Suspense fallback={<DelayedPageLoader delayMs={hasBooted ? 180 : 0} />}>
          <Routes location={location}>
            <Route path="/" element={<NonAdminRoute><HomePage /></NonAdminRoute>} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/login" element={<Navigate to="/auth" replace />} />
            <Route path="/marketplace" element={<MarketplacePage />} />
            <Route path="/items/:id" element={<ItemDetailPage />} />
            <Route path="/item/:id" element={<LegacyItemRedirect />} />
            <Route path="/group-invite/:token" element={<GroupInvitePage />} />
            <Route path="/account-suspended" element={<AccountSuspendedPage />} />
            <Route path="/owners/:id" element={<PublicProfilePage />} />
            <Route path="/packs" element={<NonAdminRoute><SubscriptionsPage /></NonAdminRoute>} />
            <Route path="/subscriptions" element={<NonAdminRoute><SubscriptionsPage /></NonAdminRoute>} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute userOnly>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/list-item"
              element={
                <ProtectedRoute userOnly>
                  <ListItemPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/edit-item/:id"
              element={
                <ProtectedRoute userOnly>
                  <ListItemPage />
                </ProtectedRoute>
              }
            />
            <Route path="/active-loops" element={<ProtectedRoute userOnly><LegacyActiveLoopsRedirect /></ProtectedRoute>} />
            <Route path="/rentals" element={<ProtectedRoute userOnly><LegacyActiveLoopsRedirect /></ProtectedRoute>} />
            <Route
              path="/wallet"
              element={
                <ProtectedRoute userOnly>
                  <WalletPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/business"
              element={
                <ProtectedRoute userOnly>
                  <BusinessDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfileSupportPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/verify"
              element={
                <ProtectedRoute userOnly>
                  <VerifyKycPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
}

function dismissInitialPreloader() {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('loopa-preloader');
  if (!el || el.dataset.dismissed) return;
  el.dataset.dismissed = '1';
  el.classList.add('is-hiding');
  setTimeout(() => {
    el.remove();
  }, 260);
}

function isLocalMaintenanceBypass() {
  if (import.meta.env.DEV) return true;
  if (typeof window === 'undefined') return false;
  return ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
}

function OAuthRedirectHandler() {
  const {
    user,
    isAdmin,
    loading,
    needsEmailConfirmation,
    confirmEmailVerification,
    oauthRedirectReady,
    consumeOAuthRedirect,
    passwordRecovery,
    clearPasswordRecovery,
    authCallbackNotice,
    consumeAuthCallbackNotice,
    refreshProfile,
  } = useAuth();
  const { maintenanceMode, loading: settingsLoading } = useSiteSettings();
  const effectiveMaintenanceMode = maintenanceMode && !isLocalMaintenanceBypass();
  const { addToast } = useToast();
  const { tr } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const prevPathnameRef = useRef(location.pathname);

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
    const errMsg = searchParams.get('error_description') || hashParams.get('error_description') || searchParams.get('error') || hashParams.get('error');
    if (errMsg) {
      consumeOAuthRedirect();
      consumeAuthCallbackNotice();
      addToast({
        title: tr('Authentication failed', 'Échec d’authentification', 'فشل التحقق'),
        description: decodeURIComponent(errMsg.replace(/\+/g, ' ')),
        type: 'error',
      });
      navigate('/auth', { replace: true });
    }
  }, [location.search, location.hash, consumeOAuthRedirect, consumeAuthCallbackNotice, addToast, tr, navigate]);

  useEffect(() => {
    const prevPath = prevPathnameRef.current;
    prevPathnameRef.current = location.pathname;

    if (loading || !passwordRecovery) return;

    // If user intentionally navigated away from /auth (e.g. clicking navbar links), exit recovery mode cleanly
    if (prevPath === '/auth' && location.pathname !== '/auth') {
      clearPasswordRecovery();
      return;
    }

    // Redirect once into /auth?type=recovery when landing directly on another route with recovery active
    if (prevPath !== '/auth' && location.pathname !== '/auth') {
      navigate('/auth?type=recovery', { replace: true });
    }
  }, [loading, passwordRecovery, clearPasswordRecovery, location.pathname, navigate]);

  useEffect(() => {
    if (loading || !authCallbackNotice || authCallbackNotice.type === 'error') return;

    const { type, message } = authCallbackNotice;
    if (type === 'signup') {
      consumeAuthCallbackNotice();
      refreshProfile?.();
      addToast({
        title: tr('Email confirmed!', 'E-mail confirmé !', 'تم تأكيد البريد الإلكتروني!'),
        description: tr(
          'Your LOOPA account is verified and ready to use.',
          'Votre compte LOOPA est vérifié et prêt à être utilisé.',
          'تم توثيق حسابك في LOOPA وهو جاهز الآن.'
        ),
        type: 'success',
        duration: 6000,
      });
      if (user && !passwordRecovery && !effectiveMaintenanceMode && ['/', '/auth'].includes(location.pathname)) {
        navigate(isAdmin ? '/admin' : '/dashboard', { replace: true });
      }
      return;
    }

    if (type === 'email_change') {
      consumeAuthCallbackNotice();
      refreshProfile?.();
      addToast({
        title: tr('New email confirmed!', 'Nouvel e-mail confirmé !', 'تم تأكيد البريد الجديد!'),
        description: tr(
          'Your LOOPA email address has been updated successfully.',
          'L’adresse e-mail de votre compte LOOPA a été mise à jour.',
          'تم تحديث البريد الإلكتروني لحسابك بنجاح.'
        ),
        type: 'success',
        duration: 6000,
      });
      if (user && !passwordRecovery && location.pathname === '/auth') {
        navigate('/profile', { replace: true });
      }
      return;
    }

    if (type === 'oauth_confirm') {
      if (!user) return;
      consumeAuthCallbackNotice();
      confirmEmailVerification?.().then(() => {
        if (typeof window !== 'undefined') {
          window.sessionStorage.removeItem(`loopa-oauth-confirm-sent-${user.id}`);
        }
        addToast({
          title: tr('Email confirmed!', 'E-mail confirmé !', 'تم تأكيد البريد الإلكتروني!'),
          description: tr(
            'Your LOOPA account is verified and ready to use.',
            'Votre compte LOOPA est vérifié et prêt à être utilisé.',
            'تم توثيق حسابك في LOOPA وهو جاهز الآن.'
          ),
          type: 'success',
          duration: 6000,
        });
        if (!passwordRecovery && (!effectiveMaintenanceMode || isAdmin) && ['/', '/auth'].includes(location.pathname)) {
          navigate(isAdmin ? '/admin' : '/dashboard', { replace: true });
        }
      });
      return;
    }

    if (type === 'magiclink') {
      consumeAuthCallbackNotice();
      if (user && needsEmailConfirmation) {
        confirmEmailVerification?.();
      }
      addToast({
        title: tr('Signed in via Magic Link!', 'Connecté par lien magique !', 'تم الدخول عبر الرابط السحري!'),
        description: tr('Welcome back to LOOPA.', 'Bon retour sur LOOPA.', 'مرحباً بعودتك إلى LOOPA.'),
        type: 'success',
      });
      if (user && !passwordRecovery && (!effectiveMaintenanceMode || isAdmin) && ['/', '/auth'].includes(location.pathname)) {
        navigate(isAdmin ? '/admin' : '/dashboard', { replace: true });
      }
      return;
    }

    if (type === 'notice' && message) {
      consumeAuthCallbackNotice();
      addToast({
        title: tr('Email confirmation step complete', 'Étape de confirmation terminée', 'تمت خطوة التأكيد'),
        description: decodeURIComponent(message.replace(/\+/g, ' ')),
        type: 'info',
        duration: 7000,
      });
    }
  }, [
    loading,
    authCallbackNotice,
    consumeAuthCallbackNotice,
    confirmEmailVerification,
    needsEmailConfirmation,
    refreshProfile,
    addToast,
    tr,
    user,
    isAdmin,
    passwordRecovery,
    effectiveMaintenanceMode,
    location.pathname,
    navigate,
  ]);

  useEffect(() => {
    if (!loading && !settingsLoading && user && oauthRedirectReady && !passwordRecovery) {
      consumeOAuthRedirect();
      if (effectiveMaintenanceMode && !isAdmin) {
        addToast({
          title: tr('Website Under Maintenance', 'Site en maintenance', 'الموقع قيد الصيانة'),
          description: tr(
            'Signed in successfully, but only Admin accounts can enter while Maintenance Mode is active.',
            'Connexion réussie, mais seuls les comptes Admin peuvent accéder pendant la maintenance.',
            'تم تسجيل الدخول بنجاح، ولكن لا يُسمح إلا لحسابات الإدارة بالدخول أثناء وضع الصيانة.'
          ),
          type: 'info',
        });
        return;
      }
      if (needsEmailConfirmation) {
        addToast({
          title: tr('Confirm your Gmail', 'Confirmez votre Gmail', 'أكد بريدك Gmail'),
          description: tr(
            'We sent a confirmation link to your inbox to finish signing up.',
            'Nous avons envoyé un lien de confirmation dans votre boîte mail pour finaliser votre inscription.',
            'أرسلنا رابط تأكيد إلى بريدك الإلكتروني لإتمام إنشاء حسابك.'
          ),
          type: 'info',
          duration: 7000,
        });
        navigate('/auth?confirm=email', { replace: true });
        return;
      }
      const target = isAdmin ? '/admin' : '/dashboard';
      addToast({
        title: tr('Welcome to LOOPA!', 'Bienvenue sur LOOPA !', 'مرحباً بك في LOOPA!'),
        description: tr('Signed in with Google.', 'Connecté avec Google.', 'تم تسجيل الدخول عبر Google.'),
        type: 'success',
      });
      navigate(target, { replace: true });
    }
  }, [loading, settingsLoading, user, isAdmin, needsEmailConfirmation, effectiveMaintenanceMode, oauthRedirectReady, passwordRecovery, consumeOAuthRedirect, addToast, tr, navigate]);

  return null;
}

function MaintenanceGate({ children }) {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const { maintenanceMode } = useSiteSettings();
  const effectiveMaintenanceMode = maintenanceMode && !isLocalMaintenanceBypass();
  const location = useLocation();

  useEffect(() => {
    if (effectiveMaintenanceMode && !isAdmin) {
      dismissInitialPreloader();
    }
  }, [effectiveMaintenanceMode, isAdmin]);

  // Allow unauthenticated admins to access /auth (or /login) to sign in during Maintenance Mode
  const isAdminLoginRoute = ['/auth', '/login'].includes(location.pathname) && !user;

  if (!authLoading && effectiveMaintenanceMode && !isAdmin && !isAdminLoginRoute) {
    return <MaintenancePage />;
  }

  return children;
}

export default function App() {
  return (
    <AppErrorBoundary>
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <AuthProvider>
              <SiteSettingsProvider>
                <FavoritesProvider>
                  <UIProvider>
                    <BrowserRouter>
                      <OAuthRedirectHandler />
                      <MaintenanceGate>
                        <AppLayout>
                          <AccountStatusGuard>
                            <AnimatedRoutes onRouteReady={dismissInitialPreloader} />
                          </AccountStatusGuard>
                        </AppLayout>
                      </MaintenanceGate>
                    </BrowserRouter>
                  </UIProvider>
                </FavoritesProvider>
              </SiteSettingsProvider>
            </AuthProvider>
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  );
}

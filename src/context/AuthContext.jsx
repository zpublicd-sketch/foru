import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);

function parseAuthUrlContext() {
  if (typeof window === 'undefined') {
    return {
      type: '',
      hasTokenOrCode: false,
      message: '',
      errorDesc: '',
      isOAuthPending: false,
      isEmailType: false,
    };
  }
  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const type = (searchParams.get('type') || hashParams.get('type') || '').toLowerCase();
  const hasTokenOrCode =
    Boolean(searchParams.get('code')) ||
    Boolean(hashParams.get('access_token')) ||
    Boolean(searchParams.get('token_hash'));
  const message = searchParams.get('message') || hashParams.get('message') || '';
  const errorDesc =
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error') ||
    '';
  const isOAuthPending = window.sessionStorage.getItem('loopa-oauth-pending') === '1';
  const isEmailType = ['recovery', 'signup', 'email_change', 'magiclink', 'invite', 'oauth_confirm'].includes(type);
  return {
    type,
    hasTokenOrCode,
    message,
    errorDesc,
    isOAuthPending,
    isEmailType,
  };
}

export function AuthProvider({ children }) {
  const { addToast } = useToast();
  const initialAuthUrl = parseAuthUrlContext();
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [voluntarySignOut, setVoluntarySignOut] = useState(false);
  const [loading, setLoading] = useState(true);
  const [oauthRedirectReady, setOauthRedirectReady] = useState(() => {
    if (initialAuthUrl.isEmailType) return false;
    return initialAuthUrl.isOAuthPending || initialAuthUrl.hasTokenOrCode;
  });
  const [passwordRecovery, setPasswordRecovery] = useState(
    () => initialAuthUrl.type === 'recovery' || (initialAuthUrl.type === 'invite' && initialAuthUrl.hasTokenOrCode)
  );
  const [authCallbackNotice, setAuthCallbackNotice] = useState(() => {
    if (initialAuthUrl.errorDesc) {
      return { type: 'error', message: initialAuthUrl.errorDesc };
    }
    if (['signup', 'email_change', 'magiclink', 'invite', 'oauth_confirm'].includes(initialAuthUrl.type)) {
      return { type: initialAuthUrl.type, message: initialAuthUrl.message || '' };
    }
    if (initialAuthUrl.message) {
      return { type: 'notice', message: initialAuthUrl.message };
    }
    return null;
  });
  const hadProfileRef = useRef(false);
  const selfDeleteRef = useRef(false);

  const setSelfDeleting = useCallback((flag) => {
    selfDeleteRef.current = Boolean(flag);
  }, []);

  const consumeOAuthRedirect = useCallback(() => {
    setOauthRedirectReady(false);
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('loopa-oauth-pending');
    }
  }, []);

  const clearPasswordRecovery = useCallback(() => {
    setPasswordRecovery(false);
  }, []);

  const consumeAuthCallbackNotice = useCallback(() => {
    setAuthCallbackNotice(null);
  }, []);

  const forceSignOutDeletedUser = useCallback(async (customMessage = '') => {
    if (supabase) {
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {
        // Ignore network errors if auth record was already removed
      }
    }
    hadProfileRef.current = false;
    setSession(null);
    setUser(null);
    setProfile(null);
    if (!selfDeleteRef.current || customMessage) {
      addToast?.({
        title: 'Session ended',
        description: customMessage || 'Your account was removed or deactivated by Admin.',
        type: 'error',
      });
    }
  }, [addToast]);

  const fetchProfile = useCallback(async (userId, authUser = null, { syncEmail = false } = {}) => {
    if (!supabase || !userId) {
      hadProfileRef.current = false;
      setProfile(null);
      return null;
    }
    try {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
      if (!error && data) {
        // Sync Google / OAuth metadata (full_name, avatar_url, email) if missing on first login
        let resolvedRow = data;
        if (authUser) {
          const metaName = authUser.user_metadata?.full_name || authUser.user_metadata?.name || '';
          const metaAvatar = authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || '';
          const patch = {};
          if (!data.full_name && metaName) patch.full_name = metaName;
          if (!data.avatar_url && metaAvatar) patch.avatar_url = metaAvatar;
          if (authUser.email && (!data.email || (syncEmail && data.email !== authUser.email))) {
            patch.email = authUser.email;
          }
          if (Object.keys(patch).length > 0) {
            const { data: patched } = await supabase
              .from('profiles')
              .update(patch)
              .eq('id', userId)
              .select('*')
              .maybeSingle();
            if (patched) resolvedRow = patched;
          }
        }
        hadProfileRef.current = true;
        setProfile((prev) => (prev && JSON.stringify(prev) === JSON.stringify(resolvedRow) ? prev : resolvedRow));
        return resolvedRow;
      }
      if (!error && !data) {
        // If user previously had a profile in this session or no longer exists in auth.users, sign out immediately
        if (hadProfileRef.current) {
          await forceSignOutDeletedUser();
          return null;
        }
        const { data: userCheck, error: userErr } = await supabase.auth.getUser();
        if (userErr || !userCheck?.user) {
          await forceSignOutDeletedUser();
          return null;
        }
        if (authUser) {
          const isAdminEmail = authUser.email?.toLowerCase() === 'loopaadmin@gmail.com';
          const role = isAdminEmail
            ? 'admin'
            : authUser.user_metadata?.role === 'business'
              ? 'business'
              : 'user';
          const metaFullName =
            authUser.user_metadata?.full_name ||
            authUser.user_metadata?.name ||
            authUser.email?.split('@')[0] ||
            'Looper';
          const metaAvatarUrl =
            authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || '';
          const { data: created } = await supabase
            .from('profiles')
            .upsert({
              id: userId,
              email: authUser.email || '',
              full_name: metaFullName,
              avatar_url: metaAvatarUrl,
              phone: authUser.user_metadata?.phone || '',
              city: authUser.user_metadata?.city || 'Casablanca',
              role,
              account_mode: role === 'business' ? 'business' : 'renter',
              business_name: authUser.user_metadata?.business_name || '',
              verified_owner: isAdminEmail,
              kyc_status: isAdminEmail ? 'approved' : 'unverified',
            }, { onConflict: 'id', ignoreDuplicates: true })
            .select('*')
            .maybeSingle();
          let resolvedProfile = created;
          if (!resolvedProfile) {
            const { data: existingAfterConflict } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', userId)
              .maybeSingle();
            resolvedProfile = existingAfterConflict;
          }
          if (resolvedProfile) {
            hadProfileRef.current = true;
            setProfile(resolvedProfile);
            return resolvedProfile;
          }
        }
      }
    } catch {
      // Never leave auth loading stuck if network/Supabase fails
    }
    return null;
  }, [forceSignOutDeletedUser]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    let active = true;
    const finishLoading = () => {
      if (active) setLoading(false);
    };

    // Hard failsafe so UI can never get stuck on "Verifying LOOPA session..."
    const failsafeTimer = setTimeout(finishLoading, 2500);

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        const currentSession = data?.session || null;
        setSession(currentSession);
        setUser(currentSession?.user || null);
        const urlCtx = parseAuthUrlContext();
        const shouldSyncEmail = urlCtx.type === 'email_change' || urlCtx.type === 'signup';
        if (currentSession?.user?.id) {
          await Promise.race([
            fetchProfile(currentSession.user.id, currentSession.user, { syncEmail: shouldSyncEmail }),
            new Promise((resolve) => setTimeout(resolve, 2000)),
          ]);
        }
      })
      .catch(() => {})
      .finally(() => {
        clearTimeout(failsafeTimer);
        finishLoading();
      });

    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      try {
        if (!active) return;
        const urlCtx = parseAuthUrlContext();

        if (event === 'PASSWORD_RECOVERY') {
          setPasswordRecovery(true);
          setOauthRedirectReady(false);
        }

        if (event === 'USER_UPDATED' && urlCtx.type === 'email_change') {
          setAuthCallbackNotice({ type: 'email_change', message: urlCtx.message || '' });
        }

        setSession(newSession);
        setUser(newSession?.user || null);
        if (newSession?.user?.id) {
          if (
            event === 'SIGNED_IN' &&
            urlCtx.type !== 'recovery' &&
            !urlCtx.isEmailType &&
            (urlCtx.isOAuthPending || urlCtx.hasTokenOrCode)
          ) {
            setOauthRedirectReady(true);
          }
          const shouldSyncEmail =
            event === 'USER_UPDATED' || urlCtx.type === 'email_change' || urlCtx.type === 'signup';
          await Promise.race([
            fetchProfile(newSession.user.id, newSession.user, { syncEmail: shouldSyncEmail }),
            new Promise((resolve) => setTimeout(resolve, 2000)),
          ]);
        } else {
          setProfile(null);
        }
      } finally {
        clearTimeout(failsafeTimer);
        finishLoading();
      }
    });

    return () => {
      active = false;
      clearTimeout(failsafeTimer);
      authListener?.subscription?.unsubscribe();
    };
  }, [fetchProfile]);

  // Live Realtime subscription on current user's profile (KYC approval, wallet, points, account deletion)
  useEffect(() => {
    if (!supabase || !user?.id) return undefined;

    const subId = Math.random().toString(36).slice(2, 8);
    const channel = supabase
      .channel(`profile-live-${user.id}-${subId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${user.id}` },
        (payload) => {
          if (payload.new) {
            hadProfileRef.current = true;
            setProfile(payload.new);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'profiles', filter: `id=eq.${user.id}` },
        () => {
          forceSignOutDeletedUser();
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        () => {
          fetchProfile(user.id, user);
        }
      )
      .subscribe();

    const forceLogoutChannel = supabase
      .channel(`force-logout-${user.id}`)
      .on('broadcast', { event: 'force_logout' }, () => {
        forceSignOutDeletedUser();
      })
      .subscribe();

    const verifySessionAlive = async () => {
      if (document.visibilityState === 'hidden') return;
      const [{ data: profRow, error: profErr }, { data: authCheck, error: authErr }] = await Promise.all([
        supabase.from('profiles').select('id').eq('id', user.id).maybeSingle(),
        supabase.auth.getUser(),
      ]);

      if (authErr || !authCheck?.user) {
        await forceSignOutDeletedUser();
        return;
      }
      if (hadProfileRef.current && !profErr && !profRow) {
        await forceSignOutDeletedUser();
        return;
      }
      fetchProfile(user.id, user);
    };

    window.addEventListener('focus', verifySessionAlive);
    document.addEventListener('visibilitychange', verifySessionAlive);

    // Detect manual deletions in Supabase Table Editor (profiles) or Auth Users even while tab stays open
    const sessionPoll = setInterval(verifySessionAlive, 5000);

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(forceLogoutChannel);
      window.removeEventListener('focus', verifySessionAlive);
      document.removeEventListener('visibilitychange', verifySessionAlive);
      clearInterval(sessionPoll);
    };
  }, [user, fetchProfile, forceSignOutDeletedUser]);

  const switchAccountMode = useCallback(
    async (mode) => {
      if (!supabase || !user?.id) return;
      setProfile((prev) => (prev ? { ...prev, account_mode: mode } : prev));
      await supabase.from('profiles').update({ account_mode: mode }).eq('id', user.id);
    },
    [user?.id]
  );

  const clearVoluntarySignOut = useCallback(() => {
    setVoluntarySignOut(false);
  }, []);

  const signOut = useCallback(async () => {
    setVoluntarySignOut(true);
    if (supabase) {
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {
        // Ignore network errors if session already expired
      }
    }
    hadProfileRef.current = false;
    setSession(null);
    setUser(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(
    () => fetchProfile(user?.id, user, { syncEmail: true }),
    [fetchProfile, user]
  );

  const confirmEmailVerification = useCallback(async () => {
    if (!supabase || !user?.id) return false;
    try {
      const { data: verified, error } = await supabase.rpc('mark_email_verified');
      if (error) return false;
      await fetchProfile(user.id, user, { syncEmail: true });
      return Boolean(verified);
    } catch {
      return false;
    }
  }, [fetchProfile, user]);

  const needsEmailConfirmation = Boolean(
    user && profile?.role !== 'admin' && profile?.email_verified === false
  );

  const authValue = useMemo(
    () => ({
      session,
      user,
      profile,
      loading,
      isConfigured: isSupabaseConfigured,
      isAdmin: profile?.role === 'admin',
      isBusiness: profile?.role === 'business' || profile?.account_mode === 'business',
      isVerifiedOwner: Boolean(
        profile?.verified_owner || ['approved', 'verified'].includes(profile?.kyc_status)
      ),
      needsEmailConfirmation,
      confirmEmailVerification,
      oauthRedirectReady,
      consumeOAuthRedirect,
      passwordRecovery,
      clearPasswordRecovery,
      authCallbackNotice,
      consumeAuthCallbackNotice,
      refreshProfile,
      switchAccountMode,
      setSelfDeleting,
      signOut,
      voluntarySignOut,
      clearVoluntarySignOut,
    }),
    [
      session,
      user,
      profile,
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
      switchAccountMode,
      setSelfDeleting,
      signOut,
      voluntarySignOut,
      clearVoluntarySignOut,
    ]
  );

  return (
    <AuthContext.Provider value={authValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

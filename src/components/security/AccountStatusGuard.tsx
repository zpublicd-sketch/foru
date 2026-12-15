import React, { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';

export function isAccountRestricted(profile: Record<string, any> | null | undefined): boolean {
  if (!profile) return false;
  if (profile.role === 'admin') return false;
  if (profile.account_status === 'banned') return true;
  if (profile.account_status === 'suspended') {
    if (!profile.suspended_until) return true;
    const until = new Date(profile.suspended_until);
    return Number.isNaN(until.getTime()) || until.getTime() > Date.now();
  }
  return false;
}

const RESTRICTED_ALLOWED_PATHS = ['/account-suspended', '/auth', '/login'];

export const AccountStatusGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, refreshProfile } = useAuth();
  const { tr } = useLanguage();
  const { addToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const lastStatusRef = useRef<string | undefined>(undefined);

  // Realtime listener on profiles (id=eq.${user.id}) so suspension/ban/warning triggers immediately
  useEffect(() => {
    if (!supabase || !user?.id) return undefined;

    const uid = Math.random().toString(36).slice(2, 8);
    const channel = supabase
      .channel(`account-guard-${user.id}-${uid}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${user.id}` },
        async (payload) => {
          const updated = payload.new as Record<string, any> | null;
          if (!updated) return;

          await refreshProfile?.();

          if (isAccountRestricted(updated)) {
            addToast({
              title:
                updated.account_status === 'banned'
                  ? tr('Account Permanently Banned', 'Compte banni définitivement', 'تم حظر حسابك نهائياً')
                  : tr('Account Temporarily Suspended', 'Compte temporairement suspendu', 'تم تعليق حسابك مؤقتاً'),
              description: updated.suspension_reason || '',
              type: 'error',
              duration: 8000,
            });
            if (location.pathname !== '/account-suspended') {
              navigate('/account-suspended', { replace: true });
            }
          } else if (updated.account_status === 'warned' && lastStatusRef.current !== 'warned') {
            addToast({
              title: tr('LOOPA Safety Warning', 'Avertissement Sécurité LOOPA', 'تحذير أمان LOOPA'),
              description: tr(
                'Please keep all communication and payments inside LOOPA to avoid automatic suspension.',
                'Gardez tous vos échanges et paiements sur LOOPA pour éviter une suspension.',
                'يرجى إبقاء جميع المحادثات والمدفوعات داخل LOOPA لتجنب إيقاف الحساب.'
              ),
              type: 'error',
              duration: 7000,
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, refreshProfile, addToast, tr, navigate, location.pathname]);

  // Enforce lock & instant redirect whenever profile state indicates suspended or banned
  useEffect(() => {
    if (!profile) {
      lastStatusRef.current = undefined;
      return;
    }

    lastStatusRef.current = profile.account_status;
    const restricted = isAccountRestricted(profile);

    if (restricted && !RESTRICTED_ALLOWED_PATHS.includes(location.pathname)) {
      navigate('/account-suspended', { replace: true });
    } else if (!restricted && location.pathname === '/account-suspended' && user?.id) {
      navigate('/dashboard', { replace: true });
    }
  }, [profile, user?.id, location.pathname, navigate]);

  // Prevent flicker of protected UI before navigation resolves
  if (user?.id && isAccountRestricted(profile) && !RESTRICTED_ALLOWED_PATHS.includes(location.pathname)) {
    return null;
  }

  return <>{children}</>;
};

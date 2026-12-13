import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

const DEFAULT_SITE_SETTINGS = {
  id: 1,
  maintenance_mode: false,
  maintenance_message_en:
    'LOOPA is undergoing scheduled maintenance to bring you an even smoother rental experience. We will be back shortly.',
  maintenance_message_fr:
    'LOOPA effectue une maintenance planifiée pour améliorer votre expérience. Nous serons de retour très bientôt.',
  maintenance_message_ar:
    'تخضع منصة LOOPA حالياً لصيانة مجدولة لتقديم تجربة أفضل. سنعود للعمل قريباً.',
  estimated_return: '',
  updated_by: null,
  updated_at: null,
};

const SiteSettingsContext = createContext(null);

export function SiteSettingsProvider({ children }) {
  const { user, isAdmin } = useAuth();
  const [settings, setSettings] = useState(DEFAULT_SITE_SETTINGS);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  const fetchSettings = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }
    try {
      const { data, error } = await supabase
        .from('site_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (!error && data) {
        setSettings({ ...DEFAULT_SITE_SETTINGS, ...data });
      }
    } catch {
      // Fail open if site_settings table is not yet created
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
    if (!isSupabaseConfigured || !supabase) return undefined;

    const subId = Math.random().toString(36).slice(2, 8);
    const channel = supabase
      .channel(`site-settings-live-${subId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'site_settings', filter: 'id=eq.1' },
        (payload) => {
          if (payload.new) {
            setSettings({ ...DEFAULT_SITE_SETTINGS, ...payload.new });
          }
        }
      )
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState !== 'hidden') {
        fetchSettings();
      }
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchSettings]);

  const updateSiteSettings = useCallback(
    async (patch, auditAction = null) => {
      if (!supabase || !user?.id || !isAdmin) {
        return { ok: false, error: 'Admin permission required' };
      }

      const payload = {
        id: 1,
        ...settings,
        ...patch,
        updated_by: user.id,
      };
      delete payload.updated_at;

      const { data, error } = await supabase
        .from('site_settings')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .single();

      if (error) {
        return { ok: false, error: error.message };
      }

      if (data) {
        setSettings({ ...DEFAULT_SITE_SETTINGS, ...data });
      }

      if (auditAction) {
        await supabase.from('admin_audit_logs').insert({
          admin_id: user.id,
          admin_email: user.email || '',
          action: auditAction,
          target_type: 'site_settings',
          target_id: '1',
          details: {
            maintenance_mode: Boolean(data?.maintenance_mode),
            estimated_return: data?.estimated_return || '',
          },
        });
      }

      return { ok: true, data };
    },
    [user?.id, user?.email, isAdmin, settings]
  );

  return (
    <SiteSettingsContext.Provider
      value={{
        settings,
        loading,
        maintenanceMode: Boolean(settings?.maintenance_mode),
        updateSiteSettings,
        refetch: fetchSettings,
      }}
    >
      {children}
    </SiteSettingsContext.Provider>
  );
}

export function useSiteSettings() {
  const ctx = useContext(SiteSettingsContext);
  if (!ctx) {
    return {
      settings: DEFAULT_SITE_SETTINGS,
      loading: false,
      maintenanceMode: false,
      updateSiteSettings: async () => ({ ok: false, error: 'Context missing' }),
      refetch: async () => {},
    };
  }
  return ctx;
}

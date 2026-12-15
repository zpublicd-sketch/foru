import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

export const DEFAULT_WHATSAPP_NUMBER = '+212600000000';

export function normalizeWhatsAppDigits(rawNumber) {
  const cleaned = String(rawNumber || '')
    .replace(/[\s+\-().]/g, '')
    .replace(/\D/g, '');
  return cleaned || '212600000000';
}

export function buildWhatsAppUrl(rawNumber, defaultMessage = '') {
  const digits = normalizeWhatsAppDigits(rawNumber);
  const baseUrl = `https://wa.me/${digits}`;
  const trimmedMsg = String(defaultMessage || '').trim();
  return trimmedMsg ? `${baseUrl}?text=${encodeURIComponent(trimmedMsg)}` : baseUrl;
}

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
  whatsapp_number: DEFAULT_WHATSAPP_NUMBER,
  whatsapp_default_message: '',
  ai_enabled: true,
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
          details:
            auditAction === 'PLATFORM_TOGGLE_AI'
              ? { ai_enabled: data?.ai_enabled !== false }
              : {
                  maintenance_mode: Boolean(data?.maintenance_mode),
                  estimated_return: data?.estimated_return || '',
                  whatsapp_number: data?.whatsapp_number || DEFAULT_WHATSAPP_NUMBER,
                  ai_enabled: data?.ai_enabled !== false,
                },
        });
      }

      return { ok: true, data };
    },
    [user?.id, user?.email, isAdmin, settings]
  );

  const whatsappNumber = settings?.whatsapp_number || DEFAULT_WHATSAPP_NUMBER;
  const whatsappDefaultMessage = settings?.whatsapp_default_message || '';
  const whatsappUrl = buildWhatsAppUrl(whatsappNumber, whatsappDefaultMessage);
  const aiEnabled = settings?.ai_enabled !== false;

  const value = useMemo(
    () => ({
      settings,
      loading,
      maintenanceMode: Boolean(settings?.maintenance_mode),
      aiEnabled,
      whatsappNumber,
      whatsappDefaultMessage,
      whatsappUrl,
      updateSiteSettings,
      refetch: fetchSettings,
    }),
    [
      settings,
      loading,
      aiEnabled,
      whatsappNumber,
      whatsappDefaultMessage,
      whatsappUrl,
      updateSiteSettings,
      fetchSettings,
    ]
  );

  return (
    <SiteSettingsContext.Provider value={value}>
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
      aiEnabled: true,
      whatsappNumber: DEFAULT_WHATSAPP_NUMBER,
      whatsappDefaultMessage: '',
      whatsappUrl: buildWhatsAppUrl(DEFAULT_WHATSAPP_NUMBER, ''),
      updateSiteSettings: async () => ({ ok: false, error: 'Context missing' }),
      refetch: async () => {},
    };
  }
  return ctx;
}

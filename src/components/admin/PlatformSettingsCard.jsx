import React, { useEffect, useState } from 'react';
import { ExternalLink, MessageCircle, Phone, Save } from 'lucide-react';
import { SpotlightCard } from '../ui/SpotlightCard';
import {
  DEFAULT_WHATSAPP_NUMBER,
  buildWhatsAppUrl,
  normalizeWhatsAppDigits,
  useSiteSettings,
} from '../../context/SiteSettingsContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';

export function PlatformSettingsCard({ onAfterChange }) {
  const { settings, updateSiteSettings } = useSiteSettings();
  const { tr } = useLanguage();
  const { addToast } = useToast();

  const [whatsappNumber, setWhatsappNumber] = useState(
    settings.whatsapp_number || DEFAULT_WHATSAPP_NUMBER
  );
  const [defaultMessage, setDefaultMessage] = useState(
    settings.whatsapp_default_message || ''
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setWhatsappNumber(settings.whatsapp_number || DEFAULT_WHATSAPP_NUMBER);
    setDefaultMessage(settings.whatsapp_default_message || '');
  }, [settings.whatsapp_number, settings.whatsapp_default_message]);

  const rawDigits = String(whatsappNumber || '')
    .replace(/[\s+\-().]/g, '')
    .replace(/\D/g, '');
  const previewUrl = buildWhatsAppUrl(whatsappNumber, defaultMessage);

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;

    if (rawDigits.length < 8 || rawDigits.length > 15) {
      addToast({
        title: tr('Invalid WhatsApp number', 'Numéro WhatsApp invalide', 'رقم واتساب غير صالح'),
        description: tr(
          'Include country code and 8–15 digits (e.g. +212 600 000 000).',
          'Incluez l’indicatif pays et 8 à 15 chiffres (ex: +212 600 000 000).',
          'أدخل رمز الدولة مع 8 إلى 15 رقماً (مثال: 000 000 600 212+).'
        ),
        type: 'error',
      });
      return;
    }

    setSaving(true);
    const cleanedDisplay = `+${normalizeWhatsAppDigits(whatsappNumber)}`;
    const res = await updateSiteSettings(
      {
        whatsapp_number: cleanedDisplay,
        whatsapp_default_message: defaultMessage.trim(),
      },
      'platform_update_whatsapp'
    );
    setSaving(false);

    if (!res.ok) {
      addToast({
        title: tr('Failed to save platform settings', 'Échec de l’enregistrement', 'فشل حفظ إعدادات المنصة'),
        description: res.error,
        type: 'error',
      });
      return;
    }

    await onAfterChange?.();
    addToast({
      title: tr('Support WhatsApp updated!', 'WhatsApp Support mis à jour !', 'تم تحديث رقم دعم واتساب!'),
      description: tr(
        `Live footer and support links now point to ${cleanedDisplay}.`,
        `Le pied de page et les liens pointent maintenant vers ${cleanedDisplay}.`,
        `تم تحديث جميع روابط الدعم في الموقع إلى ${cleanedDisplay}.`
      ),
      type: 'success',
    });
  };

  return (
    <SpotlightCard innerClassName="p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500 shrink-0">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              {tr('Platform Settings — Support WhatsApp', 'Paramètres Plateforme — Support WhatsApp', 'إعدادات المنصة — دعم واتساب')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tr(
                'Update the official WhatsApp support number and optional pre-filled greeting used across the site footer and support links.',
                'Modifiez le numéro WhatsApp officiel et le message pré-rempli utilisés dans le pied de page et les liens de support.',
                'حدّث رقم واتساب الرسمي للدعم والرسالة الافتراضية المستخدمة في أسفل الموقع وروابط المساعدة.'
              )}
            </p>
          </div>
        </div>

        <a
          href={previewUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full glass-pill px-3.5 py-1.5 text-[11px] font-mono text-emerald-500 hover:border-emerald-500/45 transition-colors self-start sm:self-center shrink-0"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span dir="ltr">{previewUrl.split('?')[0]}</span>
        </a>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-200/70 dark:border-white/10 text-xs items-end">
        <div className="md:col-span-4">
          <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
            {tr('Support WhatsApp Number', 'Numéro WhatsApp Support', 'رقم واتساب للدعم')}{' '}
            <span dir="ltr" className="text-slate-400 font-mono">(+212)</span>
          </label>
          <div className="relative">
            <Phone className="w-3.5 h-3.5 text-emerald-500 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              dir="ltr"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="+212 600 000 000"
              className="loopa-input ps-9 font-mono text-xs"
            />
          </div>
        </div>

        <div className="md:col-span-5">
          <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
            {tr('Default Message (Optional)', 'Message par Défaut (Optionnel)', 'الرسالة الافتراضية (اختياري)')}
          </label>
          <input
            type="text"
            value={defaultMessage}
            onChange={(e) => setDefaultMessage(e.target.value)}
            placeholder={tr(
              'Hello LOOPA Support, I need assistance...',
              'Bonjour Support LOOPA, j’ai besoin d’aide...',
              'مرحباً فريق دعم LOOPA، أحتاج إلى مساعدة...'
            )}
            className="loopa-input text-xs"
          />
        </div>

        <div className="md:col-span-3">
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-loop-gradient px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving
              ? tr('Saving...', 'Enregistrement...', 'جاري الحفظ...')
              : tr('Save WhatsApp Settings', 'Enregistrer WhatsApp', 'حفظ إعدادات واتساب')}
          </button>
        </div>
      </form>
    </SpotlightCard>
  );
}

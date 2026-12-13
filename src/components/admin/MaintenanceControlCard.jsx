import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Clock, Lock, Save, ShieldCheck, Unlock, Wrench } from 'lucide-react';
import { SpotlightCard } from '../ui/SpotlightCard';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';

export function MaintenanceControlCard({ onAfterChange }) {
  const { settings, maintenanceMode, updateSiteSettings } = useSiteSettings();
  const { tr } = useLanguage();
  const { addToast } = useToast();

  const [msgEn, setMsgEn] = useState(settings.maintenance_message_en || '');
  const [msgFr, setMsgFr] = useState(settings.maintenance_message_fr || '');
  const [msgAr, setMsgAr] = useState(settings.maintenance_message_ar || '');
  const [estReturn, setEstReturn] = useState(settings.estimated_return || '');
  const [saving, setSaving] = useState(false);
  const [confirmLockOpen, setConfirmLockOpen] = useState(false);

  useEffect(() => {
    setMsgEn(settings.maintenance_message_en || '');
    setMsgFr(settings.maintenance_message_fr || '');
    setMsgAr(settings.maintenance_message_ar || '');
    setEstReturn(settings.estimated_return || '');
  }, [
    settings.maintenance_message_en,
    settings.maintenance_message_fr,
    settings.maintenance_message_ar,
    settings.estimated_return,
  ]);

  const handleToggleClick = async () => {
    if (saving) return;
    if (!maintenanceMode) {
      setConfirmLockOpen(true);
      return;
    }
    setSaving(true);
    const res = await updateSiteSettings(
      {
        maintenance_mode: false,
        maintenance_message_en: msgEn.trim() || settings.maintenance_message_en,
        maintenance_message_fr: msgFr.trim() || settings.maintenance_message_fr,
        maintenance_message_ar: msgAr.trim() || settings.maintenance_message_ar,
        estimated_return: estReturn.trim(),
      },
      'maintenance_disable'
    );
    setSaving(false);
    if (!res.ok) {
      addToast({ title: tr('Could not unlock site', 'Échec du déverrouillage', 'تعذر فتح الموقع'), description: res.error, type: 'error' });
      return;
    }
    await onAfterChange?.();
    addToast({
      title: tr('Website Unlocked — Back Online!', 'Site Déverrouillé — En Ligne !', 'تم إلغاء وضع الصيانة — الموقع متاح للجميع!'),
      type: 'success',
    });
  };

  const handleConfirmLock = async () => {
    if (saving) return;
    setSaving(true);
    const res = await updateSiteSettings(
      {
        maintenance_mode: true,
        maintenance_message_en: msgEn.trim() || settings.maintenance_message_en,
        maintenance_message_fr: msgFr.trim() || settings.maintenance_message_fr,
        maintenance_message_ar: msgAr.trim() || settings.maintenance_message_ar,
        estimated_return: estReturn.trim(),
      },
      'maintenance_enable'
    );
    setSaving(false);
    setConfirmLockOpen(false);
    if (!res.ok) {
      addToast({ title: tr('Could not lock site', 'Échec du verrouillage', 'تعذر قفل الموقع'), description: res.error, type: 'error' });
      return;
    }
    await onAfterChange?.();
    addToast({
      title: tr('Maintenance Mode Enabled', 'Mode Maintenance Activé', 'تم تفعيل وضع الصيانة'),
      description: tr('Non-admin users are now seeing the maintenance screen.', 'Les utilisateurs non-admin voient l’écran de maintenance.', 'يرى المستخدمون غير المشرفين شاشة الصيانة الآن.'),
      type: 'info',
    });
  };

  const handleSaveMessages = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    const res = await updateSiteSettings(
      {
        maintenance_message_en: msgEn.trim() || settings.maintenance_message_en,
        maintenance_message_fr: msgFr.trim() || settings.maintenance_message_fr,
        maintenance_message_ar: msgAr.trim() || settings.maintenance_message_ar,
        estimated_return: estReturn.trim(),
      },
      'maintenance_update_settings'
    );
    setSaving(false);
    if (!res.ok) {
      addToast({ title: tr('Failed to save settings', 'Échec de l’enregistrement', 'فشل حفظ الإعدادات'), description: res.error, type: 'error' });
      return;
    }
    await onAfterChange?.();
    addToast({
      title: tr('Maintenance settings saved!', 'Paramètres de maintenance enregistrés !', 'تم حفظ إعدادات الصيانة!'),
      type: 'success',
    });
  };

  const confirmModal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {confirmLockOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => !saving && setConfirmLockOpen(false)}
                className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 12 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md rounded-3xl border border-rose-500/35 bg-white dark:bg-[#12151E] shadow-2xl p-6 space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-display font-extrabold text-lg text-slate-900 dark:text-white">
                        {tr('Lock Website for Maintenance?', 'Verrouiller le Site pour Maintenance ?', 'قفل الموقع لوضع الصيانة؟')}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {tr(
                          'All guests and regular users will be blocked immediately in real time and shown the Maintenance screen. Admins remain unaffected.',
                          'Tous les visiteurs et utilisateurs seront bloqués immédiatement en temps réel. Les admins gardent l’accès complet.',
                          'سيتم حجب الموقع فوراً عن الزوار والمستخدمين وإظهار شاشة الصيانة. سيحتفظ المشرفون بالوصول الكامل.'
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3.5 text-xs space-y-1">
                    <p className="font-mono text-[10px] uppercase text-slate-400">
                      {tr('Message Preview (EN / FR / AR)', 'Aperçu du message', 'معاينة الرسالة')}
                    </p>
                    <p className="text-slate-700 dark:text-slate-200 line-clamp-2">{msgEn}</p>
                    {estReturn.trim() && (
                      <p className="text-[11px] font-mono text-amber-400">
                        {tr('Estimated return:', 'Retour estimé :', 'العودة المتوقعة:')} {estReturn.trim()}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleConfirmLock}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500 py-2.5 px-4 text-xs font-bold text-white hover:bg-rose-600 disabled:opacity-50"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      {saving ? tr('Locking...', 'Verrouillage...', 'جاري القفل...') : tr('Confirm Website Lock', 'Confirmer Verrouillage', 'تأكيد قفل الموقع')}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmLockOpen(false)}
                      className="rounded-xl glass-pill px-4 py-2.5 text-xs font-semibold"
                    >
                      {tr('Cancel', 'Annuler', 'إلغاء')}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <>
      <SpotlightCard
        innerClassName={`p-5 sm:p-6 space-y-4 border ${
          maintenanceMode ? 'border-amber-500/45 bg-amber-500/[0.04]' : ''
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                maintenanceMode
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/35'
                  : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
              }`}
            >
              {maintenanceMode ? <Lock className="w-5 h-5" /> : <Wrench className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  {tr('Maintenance Mode / Lock Website', 'Mode Maintenance / Verrouillage du Site', 'وضع الصيانة / قفل الموقع')}
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase ${
                    maintenanceMode
                      ? 'bg-amber-500/20 text-amber-400 border border-amber-500/35'
                      : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  }`}
                >
                  {maintenanceMode ? tr('LOCKED • MAINTENANCE ON', 'VERROUILLÉ • ON', 'مقفل • الصيانة مفعلة') : tr('LIVE • ONLINE', 'EN LIGNE • OFF', 'متاح للجميع')}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tr(
                  'Toggle live website access in real time. Guests and non-admin users are redirected to the Maintenance screen while Admins keep full access.',
                  'Contrôlez l’accès au site en temps réel. Les non-admins voient l’écran de maintenance tandis que les admins gardent l’accès complet.',
                  'تحكم في إتاحة الموقع بشكل فوري. يرى الزوار والمستخدمون شاشة الصيانة بينما يحتفظ المشرفون بكامل الصلاحيات.'
                )}
              </p>
            </div>
          </div>

          {/* Toggle Switch + Action */}
          <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
            <button
              type="button"
              role="switch"
              aria-checked={maintenanceMode}
              disabled={saving}
              onClick={handleToggleClick}
              className={`relative inline-flex h-8 w-14 items-center rounded-full p-1 transition-colors duration-200 focus:outline-none ${
                maintenanceMode ? 'bg-amber-500' : 'bg-slate-300 dark:bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform duration-200 ${
                  maintenanceMode ? 'ltr:translate-x-6 rtl:-translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleToggleClick}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white transition-colors ${
                maintenanceMode ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-rose-500 hover:bg-rose-600'
              }`}
            >
              {maintenanceMode ? (
                <>
                  <Unlock className="w-3.5 h-3.5" /> {tr('Unlock Website', 'Déverrouiller', 'فتح الموقع')}
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" /> {tr('Lock Website', 'Verrouiller', 'قفل الموقع')}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Editable Maintenance Messages (EN / FR / AR) + Estimated Return */}
        <form onSubmit={handleSaveMessages} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-200/70 dark:border-white/10 text-xs">
          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {tr('Message (English)', 'Message (Anglais)', 'الرسالة (EN)')}
            </label>
            <textarea
              rows={2}
              value={msgEn}
              onChange={(e) => setMsgEn(e.target.value)}
              className="loopa-input text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {tr('Message (French)', 'Message (Français)', 'الرسالة (FR)')}
            </label>
            <textarea
              rows={2}
              value={msgFr}
              onChange={(e) => setMsgFr(e.target.value)}
              className="loopa-input text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {tr('Message (Arabic)', 'Message (Arabe)', 'الرسالة (AR)')}
            </label>
            <textarea
              rows={2}
              dir="rtl"
              value={msgAr}
              onChange={(e) => setMsgAr(e.target.value)}
              className="loopa-input text-xs"
            />
          </div>
          <div className="flex flex-col justify-between gap-2">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {tr('Estimated Return (Optional)', 'Retour Estimé (Optionnel)', 'وقت العودة المتوقع (اختياري)')}
              </label>
              <div className="relative">
                <Clock className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={estReturn}
                  onChange={(e) => setEstReturn(e.target.value)}
                  placeholder={tr('e.g., ~30 mins or 18:00 GMT+1', 'Ex: ~30 min ou 18h00', 'مثال: بعد 30 دقيقة أو 18:00')}
                  className="loopa-input ps-9 text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-loop-gradient px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? tr('Saving...', 'Enregistrement...', 'جاري الحفظ...') : tr('Save Maintenance Messages', 'Enregistrer Messages', 'حفظ رسائل الصيانة')}
            </button>
          </div>
        </form>
      </SpotlightCard>

      {confirmModal}
    </>
  );
}

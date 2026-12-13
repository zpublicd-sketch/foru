import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Eye,
  Lock,
  Save,
  Settings,
  ShieldAlert,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import { SpotlightCard } from '../ui/SpotlightCard';
import { LoopaLogo } from '../ui/LoopaLogo';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';

function MaintenanceConfirmModal({
  open,
  mode, // 'lock' | 'unlock'
  saving,
  msgPreview,
  estReturn,
  onConfirm,
  onClose,
}) {
  const { tr } = useLanguage();
  if (typeof document === 'undefined') return null;

  const isLocking = mode === 'lock';

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !saving && onClose()}
          className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-3xl border bg-white dark:bg-[#12151E] shadow-2xl p-6 space-y-4 ${
              isLocking ? 'border-rose-500/40' : 'border-emerald-500/40'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                  isLocking
                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                }`}
              >
                {isLocking ? <AlertTriangle className="w-5 h-5" /> : <Unlock className="w-5 h-5" />}
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-extrabold text-lg text-slate-900 dark:text-white">
                  {isLocking
                    ? tr('Lock Website for Maintenance?', 'Verrouiller le Site pour Maintenance ?', 'قفل الموقع لوضع الصيانة؟')
                    : tr('Go Live & Unlock Website?', 'Remettre le Site en Ligne ?', 'إلغاء القفل وتشغيل الموقع؟')}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isLocking
                    ? tr(
                        'Lock LOOPA for all guests and non-admin users? They will see the Maintenance screen immediately while Admins keep full access.',
                        'Verrouiller LOOPA pour tous les visiteurs et utilisateurs ? Ils verront l’écran de maintenance tandis que les admins gardent l’accès complet.',
                        'هل تريد قفل LOOPA لجميع الزوار والمستخدمين؟ سيرون شاشة الصيانة فوراً بينما يحتفظ المشرفون بالوصول الكامل.'
                      )
                    : tr(
                        'Restore public marketplace, bookings, and login access immediately for all users?',
                        'Rétablir l’accès public au marché, aux réservations et à la connexion pour tous les utilisateurs ?',
                        'هل تريد استعادة الوصول العام للسوق والحجوزات وتسجيل الدخول لجميع المستخدمين فوراً؟'
                      )}
                </p>
              </div>
            </div>

            {isLocking && (
              <div className="rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3.5 text-xs space-y-1">
                <p className="font-mono text-[10px] uppercase text-slate-400">
                  {tr('Message Preview', 'Aperçu du message', 'معاينة الرسالة')}
                </p>
                <p className="text-slate-700 dark:text-slate-200 line-clamp-2">{msgPreview}</p>
                {estReturn?.trim() && (
                  <p className="text-[11px] font-mono text-amber-400">
                    {tr('Estimated return:', 'Retour estimé :', 'العودة المتوقعة:')} {estReturn.trim()}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={onConfirm}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-4 text-xs font-bold text-white disabled:opacity-50 ${
                  isLocking ? 'bg-rose-500 hover:bg-rose-600' : 'bg-emerald-500 hover:bg-emerald-600'
                }`}
              >
                {isLocking ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                {saving
                  ? tr('Updating...', 'Mise à jour...', 'جاري التحديث...')
                  : isLocking
                    ? tr('Confirm Website Lock', 'Confirmer Verrouillage', 'تأكيد قفل الموقع')
                    : tr('Confirm Go Live', 'Confirmer Mise en Ligne', 'تأكيد تشغيل الموقع')}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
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
  );
}

export function MaintenanceStatusStrip({ onManageSettings, onAfterChange }) {
  const { settings, maintenanceMode, updateSiteSettings } = useSiteSettings();
  const { tr } = useLanguage();
  const { addToast } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleConfirmGoLive = async () => {
    if (saving) return;
    setSaving(true);
    const res = await updateSiteSettings({ maintenance_mode: false }, 'maintenance_disable');
    setSaving(false);
    setConfirmOpen(false);
    if (!res.ok) {
      addToast({
        title: tr('Could not unlock site', 'Échec du déverrouillage', 'تعذر فتح الموقع'),
        description: res.error,
        type: 'error',
      });
      return;
    }
    await onAfterChange?.();
    addToast({
      title: tr('Website Unlocked — Back Online!', 'Site Déverrouillé — En Ligne !', 'تم إلغاء القفل — الموقع متاح للجميع!'),
      type: 'success',
    });
  };

  return (
    <>
      <div
        className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors ${
          maintenanceMode
            ? 'border-amber-500/55 bg-amber-500/10 shadow-[0_0_20px_rgba(245,158,11,0.12)]'
            : 'border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-[#11141D]/80'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {maintenanceMode ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-500/40 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase text-amber-500 dark:text-amber-300">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                {tr('MAINTENANCE ACTIVE', 'MAINTENANCE ACTIVE', 'وضع الصيانة مفعّل')}
              </span>
              {settings?.estimated_return?.trim() && (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-600 dark:text-amber-300">
                  <Clock className="w-3.5 h-3.5" />
                  {tr('Est. return:', 'Retour estimé :', 'العودة المتوقعة:')} {settings.estimated_return}
                </span>
              )}
              <span className="text-slate-600 dark:text-slate-300 hidden sm:inline">
                {tr(
                  'Public visitors are seeing the maintenance screen.',
                  'Les visiteurs voient actuellement l’écran de maintenance.',
                  'يرى الزوار شاشة الصيانة حالياً.'
                )}
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase text-emerald-500 dark:text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                {tr('LIVE • ONLINE', 'EN LIGNE • ACTIF', 'متاح للجميع')}
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                {tr(
                  'Platform is live for renters, owners, and visitors.',
                  'La plateforme est en ligne pour tous les utilisateurs.',
                  'المنصة تعمل ومتاحة للجميع حالياً.'
                )}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {maintenanceMode && (
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white transition-colors"
            >
              <Unlock className="w-3.5 h-3.5" />
              {tr('Go Live', 'Mettre en Ligne', 'إلغاء القفل وتشغيل الموقع')}
            </button>
          )}
          <button
            type="button"
            onClick={onManageSettings}
            className="inline-flex items-center gap-1.5 rounded-xl glass-pill px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#E84393] hover:border-[#E84393]/40 transition-colors"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{tr('Manage Settings', 'Gérer Paramètres', 'إدارة الإعدادات')}</span>
            <ArrowRight className="w-3.5 h-3.5 rtl-flip" />
          </button>
        </div>
      </div>

      <MaintenanceConfirmModal
        open={confirmOpen}
        mode="unlock"
        saving={saving}
        onConfirm={handleConfirmGoLive}
        onClose={() => !saving && setConfirmOpen(false)}
      />
    </>
  );
}

export function MaintenanceControlCard({ onAfterChange }) {
  const { settings, maintenanceMode, updateSiteSettings } = useSiteSettings();
  const { lang, tr } = useLanguage();
  const { addToast } = useToast();

  const [msgEn, setMsgEn] = useState(settings.maintenance_message_en || '');
  const [msgFr, setMsgFr] = useState(settings.maintenance_message_fr || '');
  const [msgAr, setMsgAr] = useState(settings.maintenance_message_ar || '');
  const [estReturn, setEstReturn] = useState(settings.estimated_return || '');
  const [editorLang, setEditorLang] = useState(() => (['en', 'fr', 'ar'].includes(lang) ? lang : 'en'));
  const [saving, setSaving] = useState(false);
  const [confirmMode, setConfirmMode] = useState(null); // 'lock' | 'unlock' | null
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLang, setPreviewLang] = useState(() => (['en', 'fr', 'ar'].includes(lang) ? lang : 'en'));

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

  const hasUnsavedChanges =
    msgEn !== (settings.maintenance_message_en || '') ||
    msgFr !== (settings.maintenance_message_fr || '') ||
    msgAr !== (settings.maintenance_message_ar || '') ||
    estReturn !== (settings.estimated_return || '');

  const currentEditorValue =
    editorLang === 'fr' ? msgFr : editorLang === 'ar' ? msgAr : msgEn;

  const setCurrentEditorValue = (val) => {
    if (editorLang === 'fr') setMsgFr(val);
    else if (editorLang === 'ar') setMsgAr(val);
    else setMsgEn(val);
  };

  const handleConfirmToggle = async () => {
    if (saving || !confirmMode) return;
    const nextMaintenance = confirmMode === 'lock';
    setSaving(true);
    const res = await updateSiteSettings(
      {
        maintenance_mode: nextMaintenance,
        maintenance_message_en: msgEn.trim() || settings.maintenance_message_en,
        maintenance_message_fr: msgFr.trim() || settings.maintenance_message_fr,
        maintenance_message_ar: msgAr.trim() || settings.maintenance_message_ar,
        estimated_return: estReturn.trim(),
      },
      nextMaintenance ? 'maintenance_enable' : 'maintenance_disable'
    );
    setSaving(false);
    setConfirmMode(null);
    if (!res.ok) {
      addToast({
        title: nextMaintenance
          ? tr('Could not lock site', 'Échec du verrouillage', 'تعذر قفل الموقع')
          : tr('Could not unlock site', 'Échec du déverrouillage', 'تعذر فتح الموقع'),
        description: res.error,
        type: 'error',
      });
      return;
    }
    await onAfterChange?.();
    addToast({
      title: nextMaintenance
        ? tr('Maintenance Mode Enabled', 'Mode Maintenance Activé', 'تم تفعيل وضع الصيانة')
        : tr('Website Unlocked — Back Online!', 'Site Déverrouillé — En Ligne !', 'تم إلغاء القفل — الموقع متاح للجميع!'),
      description: nextMaintenance
        ? tr('Non-admin users are now seeing the maintenance screen.', 'Les utilisateurs non-admin voient l’écran de maintenance.', 'يرى المستخدمون غير المشرفين شاشة الصيانة الآن.')
        : undefined,
      type: nextMaintenance ? 'info' : 'success',
    });
  };

  const handleSaveMessages = async (e) => {
    e.preventDefault();
    if (saving || !hasUnsavedChanges) return;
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
      addToast({
        title: tr('Failed to save settings', 'Échec de l’enregistrement', 'فشل حفظ الإعدادات'),
        description: res.error,
        type: 'error',
      });
      return;
    }
    await onAfterChange?.();
    addToast({
      title: tr('Maintenance settings saved!', 'Paramètres de maintenance enregistrés !', 'تم حفظ رسائل الصيانة بنجاح!'),
      type: 'success',
    });
  };

  const presetChips = [
    { label: tr('+15 min', '+15 min', '+15 دقيقة'), val: tr('~15 minutes', '~15 minutes', 'حوالي 15 دقيقة') },
    { label: tr('+30 min', '+30 min', '+30 دقيقة'), val: tr('~30 minutes', '~30 minutes', 'حوالي 30 دقيقة') },
    { label: tr('+1 hour', '+1 heure', '+ساعة واحدة'), val: tr('~1 hour', '~1 heure', 'حوالي ساعة واحدة') },
    { label: tr('+2 hours', '+2 heures', '+ساعتين'), val: tr('~2 hours', '~2 heures', 'حوالي ساعتين') },
  ];

  const previewText =
    previewLang === 'ar'
      ? msgAr || settings.maintenance_message_ar
      : previewLang === 'fr'
        ? msgFr || settings.maintenance_message_fr
        : msgEn || settings.maintenance_message_en;

  const previewModal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {previewOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setPreviewOpen(false)}
                className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 12 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-lg rounded-[28px] border border-slate-200 dark:border-white/15 bg-[#FAFAFA] dark:bg-[#090B10] shadow-2xl overflow-hidden"
                >
                  <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 bg-white/80 dark:bg-[#11141D]">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      <Eye className="w-4 h-4 text-[#E84393]" />
                      <span>{tr('Live Maintenance Screen Preview', 'Aperçu Écran Maintenance', 'معاينة شاشة الصيانة')}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="inline-flex rounded-full p-0.5 bg-slate-200/80 dark:bg-white/10">
                        {['en', 'fr', 'ar'].map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={() => setPreviewLang(code)}
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase transition-colors ${
                              previewLang === code
                                ? 'bg-loop-gradient text-white'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {code}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewOpen(false)}
                        className="p-1.5 rounded-full hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400"
                        aria-label="Close preview"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div
                    dir={previewLang === 'ar' ? 'rtl' : 'ltr'}
                    className="p-6 sm:p-8 flex flex-col items-center text-center space-y-4"
                  >
                    <LoopaLogo size={28} wordmarkClassName="text-lg" />
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-[10px] font-mono font-bold uppercase text-amber-500 dark:text-amber-300">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      {previewLang === 'ar'
                        ? 'صيانة مجدولة جارية'
                        : previewLang === 'fr'
                          ? 'Maintenance en Cours'
                          : 'Scheduled Maintenance'}
                    </span>
                    <h3 className="font-display font-extrabold text-xl sm:text-2xl text-slate-900 dark:text-white">
                      {previewLang === 'ar'
                        ? 'نحن نقوم بتحديث LOOPA'
                        : previewLang === 'fr'
                          ? 'Nous Améliorons LOOPA'
                          : 'We Are Upgrading LOOPA'}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-md">
                      {previewText}
                    </p>
                    {estReturn.trim() && (
                      <div className="inline-flex items-center gap-2 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3.5 py-2 text-xs font-mono">
                        <Clock className="w-3.5 h-3.5 text-[#F97316]" />
                        <span className="text-slate-500 dark:text-slate-400">
                          {previewLang === 'ar'
                            ? 'العودة المتوقعة:'
                            : previewLang === 'fr'
                              ? 'Retour estimé :'
                              : 'Estimated return:'}
                        </span>
                        <strong className="text-slate-900 dark:text-white">{estReturn.trim()}</strong>
                      </div>
                    )}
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
        className={
          maintenanceMode
            ? 'border-amber-500/60 dark:border-rose-500/55 shadow-[0_0_32px_rgba(245,158,11,0.16)]'
            : ''
        }
        innerClassName={`p-5 sm:p-6 space-y-5 ${
          maintenanceMode ? 'bg-amber-500/[0.04]' : ''
        }`}
      >
        {/* Header + Single Primary Lock/Go Live Action */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                maintenanceMode
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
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
                  {maintenanceMode
                    ? tr('LOCKED • MAINTENANCE ON', 'VERROUILLÉ • ON', 'مقفل • الصيانة مفعلة')
                    : tr('LIVE • ONLINE', 'EN LIGNE • OFF', 'متاح للجميع')}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tr(
                  'Toggle live website access in real time. Guests and non-admin users are shown the maintenance screen while Admins keep full access.',
                  'Contrôlez l’accès au site en temps réel. Les non-admins voient l’écran de maintenance tandis que les admins gardent l’accès complet.',
                  'تحكم في إتاحة الموقع بشكل فوري. يرى الزوار والمستخدمون شاشة الصيانة بينما يحتفظ المشرفون بكامل الصلاحيات.'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => setConfirmMode(maintenanceMode ? 'unlock' : 'lock')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white transition-colors shrink-0 disabled:opacity-50 ${
              maintenanceMode
                ? 'bg-emerald-500 hover:bg-emerald-600 shadow-sm'
                : 'bg-rose-500 hover:bg-rose-600 shadow-sm'
            }`}
          >
            {maintenanceMode ? (
              <>
                <Unlock className="w-4 h-4" />
                <span>{tr('Go Live', 'Mettre en Ligne', 'إلغاء القفل وتشغيل الموقع')}</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                <span>{tr('Lock Website', 'Verrouiller le Site', 'قفل الموقع')}</span>
              </>
            )}
          </button>
        </div>

        {/* 2-Column Editor: Tabbed Multilingual Message + Estimated Return & Actions */}
        <form
          onSubmit={handleSaveMessages}
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4 border-t border-slate-200/70 dark:border-white/10 text-xs"
        >
          {/* Left Column: Tabbed Multilingual Message Editor */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-semibold text-slate-700 dark:text-slate-200">
                {tr('Maintenance Screen Message', 'Message de Maintenance', 'رسالة شاشة الصيانة')}
              </label>

              <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 gap-1">
                {[
                  { code: 'en', label: 'EN', hasText: Boolean(msgEn.trim()) },
                  { code: 'fr', label: 'FR', hasText: Boolean(msgFr.trim()) },
                  { code: 'ar', label: 'AR', hasText: Boolean(msgAr.trim()) },
                ].map((tb) => {
                  const active = editorLang === tb.code;
                  return (
                    <button
                      key={tb.code}
                      type="button"
                      onClick={() => setEditorLang(tb.code)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-mono font-bold transition-colors ${
                        active
                          ? 'bg-loop-gradient text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>{tb.label}</span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          tb.hasText
                            ? active
                              ? 'bg-white'
                              : 'bg-emerald-400'
                            : 'bg-slate-400/50'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <textarea
              rows={4}
              dir={editorLang === 'ar' ? 'rtl' : 'ltr'}
              value={currentEditorValue}
              onChange={(e) => setCurrentEditorValue(e.target.value)}
              placeholder={
                editorLang === 'ar'
                  ? 'اكتب رسالة الصيانة باللغة العربية...'
                  : editorLang === 'fr'
                    ? 'Rédigez le message de maintenance en français...'
                    : 'Write the maintenance message in English...'
              }
              className={`loopa-input text-xs sm:text-sm leading-relaxed resize-y min-h-[112px] ${
                editorLang === 'ar' ? 'text-right' : 'text-left'
              }`}
            />
          </div>

          {/* Right Column: Estimated Return + Presets + Dirty Save + Preview */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {tr('Estimated Return (Optional)', 'Retour Estimé (Optionnel)', 'وقت العودة المتوقع (اختياري)')}
                </label>
                <div className="relative">
                  <Clock className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={estReturn}
                    onChange={(e) => setEstReturn(e.target.value)}
                    placeholder={tr('e.g., ~30 minutes or 18:00 GMT+1', 'Ex: ~30 min ou 18h00', 'مثال: بعد 30 دقيقة أو 18:00')}
                    className="loopa-input ps-9 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {presetChips.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => setEstReturn(chip.val)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-mono font-semibold border transition-colors ${
                      estReturn === chip.val
                        ? 'border-[#E84393] bg-[#E84393]/15 text-[#E84393]'
                        : 'glass-pill text-slate-600 dark:text-slate-300 hover:border-[#E84393]/40'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {hasUnsavedChanges && (
                <p className="text-[11px] font-medium text-amber-500 dark:text-amber-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  {tr('Unsaved changes', 'Modifications non enregistrées', 'تغييرات غير محفوظة')}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={saving || !hasUnsavedChanges}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl glass-pill border border-slate-200 dark:border-white/15 px-4 py-2.5 text-xs font-bold text-slate-800 dark:text-white hover:border-[#E84393]/50 disabled:opacity-45 disabled:cursor-not-allowed transition-all"
                >
                  <Save className="w-3.5 h-3.5 text-[#E84393]" />
                  <span>
                    {saving
                      ? tr('Saving...', 'Enregistrement...', 'جاري الحفظ...')
                      : tr('Save Maintenance Messages', 'Enregistrer les Messages', 'حفظ رسائل الصيانة')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPreviewLang(editorLang);
                    setPreviewOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl glass-pill border border-slate-200 dark:border-white/15 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#F97316]/50 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>{tr('Preview Screen', 'Aperçu', 'معاينة الشاشة')}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      </SpotlightCard>

      <MaintenanceConfirmModal
        open={Boolean(confirmMode)}
        mode={confirmMode || 'lock'}
        saving={saving}
        msgPreview={msgEn || msgFr || msgAr}
        estReturn={estReturn}
        onConfirm={handleConfirmToggle}
        onClose={() => !saving && setConfirmMode(null)}
      />

      {previewModal}
    </>
  );
}

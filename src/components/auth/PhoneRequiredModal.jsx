import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Phone, ShieldCheck, X } from 'lucide-react';
import { MoroccanPhoneInput } from '../ui/MoroccanPhoneInput';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { normalizeMoroccanPhone, validateMoroccanPhone } from '../../utils/loopaLogic';

export function hasValidProfilePhone(profile) {
  return Boolean(profile?.phone && validateMoroccanPhone(profile.phone));
}

export function PhoneRequiredModal({ open, onClose, onSaved, actionLabel }) {
  const { user, profile, refreshProfile } = useAuth();
  const { tr } = useLanguage();
  const { addToast } = useToast();
  const [phone, setPhone] = useState(profile?.phone || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setPhone(profile?.phone || '');
      setError('');
    }
  }, [open, profile?.phone]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    if (!supabase || !user?.id) return;

    if (!validateMoroccanPhone(phone)) {
      setError(
        tr(
          'Enter a valid Moroccan mobile number (06 or 07, e.g. 06 12 34 56 78).',
          'Saisissez un numéro marocain valide (06 ou 07, ex. 06 12 34 56 78).',
          'أدخل رقم هاتف مغربي صحيح (06 أو 07، مثال: 06 12 34 56 78).'
        )
      );
      return;
    }

    const normalized = normalizeMoroccanPhone(phone);
    setSaving(true);
    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ phone: normalized })
        .eq('id', user.id);

      if (updateError) {
        setError(updateError.message);
        return;
      }

      await refreshProfile?.();
      addToast({
        title: tr('Phone number saved!', 'Numéro enregistré !', 'تم حفظ رقم الهاتف!'),
        description: tr(
          'Click the button again to complete your action.',
          'Cliquez à nouveau sur le bouton pour continuer.',
          'اضغط على الزر مرة أخرى لإتمام العملية.'
        ),
        type: 'success',
      });
      onClose?.();
      onSaved?.(normalized);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => !saving && onClose?.()}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11141D] p-6 shadow-2xl space-y-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="phone-required-title"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-loop-gradient text-white shadow-glow">
                  <Phone className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="phone-required-title"
                    className="font-display text-lg font-extrabold text-slate-900 dark:text-white"
                  >
                    {tr('Add your phone number', 'Ajoutez votre numéro', 'أضف رقم هاتفك')}
                  </h2>
                  <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {tr('Required for handover & escrow safety', 'Requis pour la remise et le séquestre', 'مطلوب للتسليم وحماية الضمان')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                aria-label={tr('Close', 'Fermer', 'إغلاق')}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {actionLabel ||
                tr(
                  'Please add a valid Moroccan mobile number (+212 06 / 07) so we can coordinate delivery, OTP handovers, and account verification.',
                  'Ajoutez un numéro marocain valide (+212 06 / 07) pour la livraison, la remise OTP et la vérification du compte.',
                  'يرجى إضافة رقم هاتف مغربي صحيح (+212 06 / 07) لتنسيق التوصيل وتسليم الطلبات والتحقق من الحساب.'
                )}
            </p>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {tr('Moroccan Phone (+212 / 06 / 07)', 'Téléphone (+212 / 06 / 07)', 'الهاتف المغربي (+212 / 06 / 07)')}
                </label>
                <MoroccanPhoneInput
                  required
                  value={phone}
                  onChange={setPhone}
                  placeholder="06 12 34 56 78"
                  ariaLabel={tr('Moroccan Phone (+212 / 06 / 07)', 'Téléphone (+212 / 06 / 07)', 'الهاتف المغربي (+212 / 06 / 07)')}
                />
              </div>

              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                >
                  {tr('Cancel', 'Annuler', 'إلغاء')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-loop-gradient px-5 py-2.5 text-xs font-bold text-white shadow-glow hover:opacity-95 disabled:opacity-50 transition-opacity"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {saving
                    ? tr('Saving...', 'Enregistrement...', 'جاري الحفظ...')
                    : tr('Save & Continue', 'Enregistrer et continuer', 'حفظ ومتابعة')}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

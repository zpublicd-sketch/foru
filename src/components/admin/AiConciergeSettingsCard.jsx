import React, { useState } from 'react';
import { Bot, Loader2, Sparkles } from 'lucide-react';
import { SpotlightCard } from '../ui/SpotlightCard';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';

export function AiConciergeSettingsCard({ onAfterChange }) {
  const { aiEnabled, updateSiteSettings } = useSiteSettings();
  const { tr } = useLanguage();
  const { addToast } = useToast();
  const [saving, setSaving] = useState(false);

  const handleToggle = async () => {
    if (saving) return;
    const nextValue = !aiEnabled;
    setSaving(true);
    const res = await updateSiteSettings(
      { ai_enabled: nextValue },
      'PLATFORM_TOGGLE_AI'
    );
    setSaving(false);

    if (!res.ok) {
      addToast({
        title: tr('Failed to update AI setting', 'Échec de mise à jour IA', 'تعذر تحديث إعداد المساعد الذكي'),
        description: res.error,
        type: 'error',
      });
      return;
    }

    await onAfterChange?.();
    addToast({
      title: nextValue
        ? tr('AI Concierge Enabled', 'Concierge LOOPA IA Activé', 'تم تفعيل مساعد LOOPA الذكي')
        : tr('AI Concierge Disabled', 'Concierge LOOPA IA Désactivé', 'تم تعطيل مساعد LOOPA الذكي'),
      description: nextValue
        ? tr(
            'The floating AI assistant button and chat drawer are now live across the platform.',
            'Le bouton flottant et le chat Concierge LOOPA IA sont maintenant actifs sur tout le site.',
            'زر المساعد الذكي ونافذة المحادثة متاحان الآن في جميع صفحات المنصة.'
          )
        : tr(
            'The floating AI assistant button and chat drawer are now hidden for all visitors and users.',
            'Le bouton flottant et le chat Concierge LOOPA IA sont maintenant masqués pour tous les utilisateurs.',
            'تم إخفاء زر المساعد الذكي ونافذة المحادثة عن جميع الزوار والمستخدمين.'
          ),
      type: nextValue ? 'success' : 'info',
    });
  };

  return (
    <SpotlightCard innerClassName="p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
              aiEnabled
                ? 'bg-[#E84393]/15 border-[#E84393]/35 text-[#E84393]'
                : 'bg-slate-200/70 dark:bg-white/5 border-slate-300 dark:border-white/10 text-slate-400'
            }`}
          >
            {aiEnabled ? <Sparkles className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                {tr('AI Concierge (Concierge LOOPA IA)', 'Concierge LOOPA IA', 'مساعد الذكاء الاصطناعي (LOOPA AI)')}
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase border ${
                  aiEnabled
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500 dark:text-emerald-400'
                    : 'bg-slate-500/15 border-slate-500/30 text-slate-500 dark:text-slate-400'
                }`}
              >
                {aiEnabled
                  ? tr('Active', 'Activé', 'مفعّل')
                  : tr('Disabled', 'Désactivé', 'معطّل')}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-2xl">
              {tr(
                'Enable or disable the floating Concierge LOOPA IA assistant and chat drawer across all pages in real time without redeploying.',
                'Activez ou désactivez l’assistant flottant Concierge LOOPA IA sur l’ensemble de la plateforme en temps réel sans redéploiement.',
                'فعّل أو عطّل زر مساعد LOOPA الذكي ونافذة المحادثة عبر جميع الصفحات بشكل فوري دون إعادة نشر الموقع.'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={aiEnabled}
            aria-label={tr('Toggle AI Concierge', 'Activer/Désactiver Concierge IA', 'تبديل حالة المساعد الذكي')}
            disabled={saving}
            onClick={handleToggle}
            className={`relative inline-flex h-8 w-14 items-center rounded-full p-1 transition-colors duration-200 focus:outline-none disabled:opacity-60 ${
              aiEnabled ? 'bg-loop-gradient' : 'bg-slate-300 dark:bg-white/15'
            }`}
          >
            <span
              className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform duration-200 ${
                aiEnabled ? 'ltr:translate-x-6 rtl:-translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleToggle}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
              aiEnabled
                ? 'glass-pill border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-rose-500/40 hover:text-rose-400'
                : 'bg-loop-gradient text-white shadow-sm hover:brightness-110'
            }`}
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {aiEnabled
                ? tr('Disable AI', 'Désactiver IA', 'تعطيل المساعد')
                : tr('Enable AI', 'Activer IA', 'تفعيل المساعد')}
            </span>
          </button>
        </div>
      </div>
    </SpotlightCard>
  );
}

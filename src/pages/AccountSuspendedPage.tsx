import React, { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Loader2,
  LogOut,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { isAccountRestricted } from '../components/security/AccountStatusGuard';

interface AppealRow {
  id: string;
  appeal_message: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_notes?: string;
  created_at: string;
  resolved_at?: string | null;
}

function formatCountdown(targetIso: string, nowMs: number) {
  const diff = Math.max(0, new Date(targetIso).getTime() - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { diff, days, hours, minutes, seconds };
}

export const AccountSuspendedPage: React.FC = () => {
  const { user, profile, loading: authLoading, refreshProfile, signOut } = useAuth();
  const { isRtl, tr } = useLanguage();
  const { addToast } = useToast();

  const [appealMessage, setAppealMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [appeals, setAppeals] = useState<AppealRow[]>([]);
  const [loadingAppeals, setLoadingAppeals] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadAppeals = useCallback(async () => {
    if (!supabase || !user?.id) {
      setAppeals([]);
      setLoadingAppeals(false);
      return;
    }
    const { data } = await supabase
      .from('suspension_appeals')
      .select('id, appeal_message, status, admin_notes, created_at, resolved_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(5);

    setAppeals((data as AppealRow[]) || []);
    setLoadingAppeals(false);
  }, [user?.id]);

  useEffect(() => {
    loadAppeals();
  }, [loadAppeals]);

  // Live countdown ticker when suspended_until is set
  useEffect(() => {
    if (!profile?.suspended_until || profile.account_status !== 'suspended') return undefined;
    const timer = setInterval(() => {
      const ts = Date.now();
      setNowMs(ts);
      if (new Date(profile.suspended_until).getTime() <= ts) {
        refreshProfile?.();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [profile?.suspended_until, profile?.account_status, refreshProfile]);

  // Realtime listener on appeals resolved by Admin
  useEffect(() => {
    if (!supabase || !user?.id) return undefined;
    const subId = Math.random().toString(36).slice(2, 8);
    const channel = supabase
      .channel(`my-appeals-${user.id}-${subId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'suspension_appeals', filter: `user_id=eq.${user.id}` },
        () => {
          loadAppeals();
          refreshProfile?.();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, loadAppeals, refreshProfile]);

  if (!authLoading && !user) {
    return <Navigate to="/auth" replace />;
  }

  if (!authLoading && profile && !isAccountRestricted(profile)) {
    return <Navigate to="/dashboard" replace />;
  }

  const isBanned = profile?.account_status === 'banned';
  const pendingAppeal = appeals.find((a) => a.status === 'pending') || null;
  const latestAppeal = appeals[0] || null;
  const countdown =
    !isBanned && profile?.suspended_until ? formatCountdown(profile.suspended_until, nowMs) : null;

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || submitting || pendingAppeal) return;
    const trimmed = appealMessage.trim();
    if (trimmed.length < 5 || trimmed.length > 500) {
      addToast({
        title: tr('Invalid appeal length', 'Longueur invalide', 'طول غير صالح'),
        description: tr(
          'Appeal must be between 5 and 500 characters.',
          'Votre recours doit contenir entre 5 et 500 caractères.',
          'يجب أن يتراوح طلب الاعتراض بين 5 و 500 حرف.'
        ),
        type: 'error',
      });
      return;
    }

    setSubmitting(true);
    const { data, error } = await supabase.rpc('submit_suspension_appeal', {
      p_message: trimmed,
    });
    setSubmitting(false);

    if (error || !data?.ok) {
      addToast({
        title: tr('Could not submit appeal', 'Échec de l’envoi', 'تعذر إرسال الاعتراض'),
        description: error?.message || data?.error || '',
        type: 'error',
      });
      return;
    }

    setAppealMessage('');
    await loadAppeals();
    addToast({
      title: tr('Appeal Submitted', 'Recours envoyé', 'تم إرسال طلب المراجعة'),
      description: tr(
        'Our Trust & Safety Admins will review your case shortly.',
        'Notre équipe Confiance & Sécurité examinera votre demande rapidement.',
        'سيقوم فريق الأمان في LOOPA بمراجعة طلبك قريباً.'
      ),
      type: 'success',
    });
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <SpotlightCard innerClassName="p-6 sm:p-8 space-y-6">
        {/* Status Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                isBanned
                  ? 'bg-rose-500/20 border border-rose-500/40 text-rose-400'
                  : 'bg-amber-500/20 border border-amber-500/40 text-amber-400'
              }`}
            >
              {isBanned ? <Ban className="w-6 h-6" /> : <ShieldAlert className="w-6 h-6" />}
            </div>
            <div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-mono font-bold uppercase ${
                  isBanned ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {isBanned
                  ? tr('Permanently Banned', 'Banni Définitivement', 'حظر دائم')
                  : tr('Account Temporarily Suspended', 'Compte Suspendu Temporairement', 'تعليق مؤقت للحساب')}
              </span>
              <h1 className="font-display font-extrabold text-xl sm:text-2xl text-slate-900 dark:text-white mt-1.5">
                {isBanned
                  ? tr('Your LOOPA Access Has Been Revoked', 'Accès LOOPA Révoqué', 'تم تقييد حسابك نهائياً')
                  : tr('Your LOOPA Account Is Paused', 'Votre Compte LOOPA est en Pause', 'تم إيقاف حسابك مؤقتاً')}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 rounded-full glass-pill px-3.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-rose-400 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {tr('Sign Out', 'Déconnexion', 'تسجيل الخروج')}
          </button>
        </div>

        {/* Reason & Strikes Box */}
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-rose-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {tr('Moderation Reason', 'Motif de la décision', 'سبب القرار')}
            </span>
            <span className="font-mono text-[11px] text-rose-300/90">
              {tr('Strikes:', 'Avertissements :', 'المخالفات:')} {profile?.violation_strikes ?? 0} / 3
            </span>
          </div>
          <p className="text-slate-700 dark:text-rose-100 leading-relaxed">
            {profile?.suspension_reason ||
              tr(
                'Automated Trust & Safety enforcement detected a chat or platform-integrity violation.',
                'La modération Trust & Safety a détecté une infraction aux règles de messagerie ou d’intégrité.',
                'رصد نظام الأمان مخالفة لقواعد المحادثة أو التهرب من المنصة.'
              )}
          </p>
        </div>

        {/* Live Countdown (if temporary suspension) */}
        {!isBanned && countdown && (
          <div className="rounded-2xl border border-white/10 bg-slate-100 dark:bg-[#090B10] p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Clock className="w-4 h-4 text-[#F97316]" />
                {tr('Time Remaining Until Reinstatement', 'Temps restant avant réactivation', 'المدة المتبقية لإعادة التفعيل')}
              </span>
              <span className="font-mono text-[11px]">
                {new Date(profile.suspended_until!).toLocaleDateString()}
              </span>
            </div>
            <div dir="ltr" className="grid grid-cols-4 gap-2 text-center font-mono">
              {[
                { val: countdown.days, label: tr('DAYS', 'JOURS', 'أيام') },
                { val: countdown.hours, label: tr('HRS', 'HRS', 'ساعات') },
                { val: countdown.minutes, label: tr('MIN', 'MIN', 'دقائق') },
                { val: countdown.seconds, label: tr('SEC', 'SEC', 'ثوان') },
              ].map((unit) => (
                <div key={unit.label} className="rounded-xl bg-white dark:bg-[#171A23] border border-slate-200 dark:border-white/10 py-2.5">
                  <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                    {String(unit.val).padStart(2, '0')}
                  </div>
                  <div className="text-[10px] text-slate-400">{unit.label}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Appeal Section */}
        <div className="border-t border-slate-200 dark:border-white/10 pt-5 space-y-4">
          <div>
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
              {tr('Think This Was a Mistake? Submit an Appeal', 'Une erreur ? Soumettre un recours', 'هل تعتقد أن هذا خطأ؟ قدّم طلب مراجعة')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tr(
                'If a harmless phrase or equipment model number was flagged falsely, explain briefly for human Admin review.',
                'Si un modèle d’équipement ou message légitime a été bloqué par erreur, expliquez-le brièvement à l’Admin.',
                'إذا تم حظر رسالة عادية أو رقم طراز معدة بالخطأ، اكتب توضيحاً مختصراً ليراجعه المشرف.'
              )}
            </p>
          </div>

          {loadingAppeals ? (
            <div className="flex items-center gap-2 text-xs text-slate-400 py-3">
              <Loader2 className="w-4 h-4 animate-spin text-[#E84393]" />
              {tr('Checking appeal status...', 'Vérification...', 'جاري التحقق من حالة الطلب...')}
            </div>
          ) : pendingAppeal ? (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-300 flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  {tr('Appeal Under Admin Review', 'Recours en cours d’examen', 'الطلب قيد المراجعة الإدارية')}
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  {new Date(pendingAppeal.created_at).toLocaleString()}
                </span>
              </div>
              <p className="text-slate-200 whitespace-pre-wrap">{pendingAppeal.appeal_message}</p>
            </div>
          ) : (
            <form onSubmit={handleSubmitAppeal} className="space-y-3">
              {latestAppeal && latestAppeal.status === 'rejected' && (
                <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-start gap-2">
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">{tr('Previous appeal rejected', 'Recours précédent refusé', 'تم رفض الطلب السابق')}</p>
                    {latestAppeal.admin_notes && <p className="mt-0.5 text-rose-200/80">{latestAppeal.admin_notes}</p>}
                  </div>
                </div>
              )}

              {latestAppeal && latestAppeal.status === 'approved' && (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{tr('Appeal approved — refreshing access...', 'Recours approuvé...', 'تمت الموافقة على الطلب...')}</span>
                </div>
              )}

              <div>
                <textarea
                  rows={4}
                  maxLength={500}
                  required
                  value={appealMessage}
                  onChange={(e) => setAppealMessage(e.target.value)}
                  placeholder={tr(
                    'Explain clearly why this suspension should be lifted (max 500 characters)...',
                    'Expliquez clairement pourquoi cette suspension doit être levée (500 car. max)...',
                    'اشرح بوضوح سبب طلب رفع التعليق (حد أقصى 500 حرف)...'
                  )}
                  className="loopa-input w-full text-xs"
                />
                <div className="flex justify-end mt-1 text-[10px] font-mono text-slate-400">
                  {appealMessage.trim().length} / 500
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || appealMessage.trim().length < 5}
                className="w-full rounded-xl bg-loop-gradient py-3 text-xs font-bold text-white shadow-glow hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 rtl-flip" />}
                {submitting
                  ? tr('Submitting Appeal...', 'Envoi...', 'جاري إرسال الطلب...')
                  : tr('Submit Appeal to Admin', 'Envoyer le recours à l’Admin', 'إرسال طلب المراجعة للإدارة')}
              </button>
            </form>
          )}
        </div>
      </SpotlightCard>
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Bot,
  CheckCheck,
  CheckCircle2,
  Clock,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { SpotlightCard } from '../ui/SpotlightCard';
import { UserAvatar } from '../ui/UserAvatar';

interface ModerationIncidentsPanelProps {
  profiles?: Array<Record<string, any>>;
  onAfterChange?: () => void;
  onPendingCountChange?: (count: number) => void;
}

const VIOLATION_BADGE: Record<string, string> = {
  off_platform_bypass: 'bg-amber-500/20 text-amber-300 border-amber-500/35',
  mutual_collusion: 'bg-rose-500/25 text-rose-300 border-rose-500/40',
  profanity: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/35',
  harassment: 'bg-red-500/20 text-red-300 border-red-500/35',
  none: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
};

export const ModerationIncidentsPanel: React.FC<ModerationIncidentsPanelProps> = ({
  profiles = [],
  onAfterChange,
  onPendingCountChange,
}) => {
  const { tr } = useLanguage();
  const { addToast } = useToast();

  const [incidents, setIncidents] = useState<Array<Record<string, any>>>([]);
  const [appeals, setAppeals] = useState<Array<Record<string, any>>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'both_users' | 'unreviewed' | 'profanity' | 'off_platform_bypass'>('all');
  const [notesByAppeal, setNotesByAppeal] = useState<Record<string, string>>({});
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [markingId, setMarkingId] = useState<string | null>(null);

  const profilesById = useMemo(() => {
    const map: Record<string, Record<string, any>> = {};
    for (const p of profiles) {
      if (p?.id) map[p.id] = p;
    }
    return map;
  }, [profiles]);

  const loadData = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    const [incRes, appRes] = await Promise.all([
      supabase
        .from('moderation_incidents')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(80),
      supabase
        .from('suspension_appeals')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(80),
    ]);

    if (incRes.error || appRes.error) {
      console.error('[ModerationIncidentsPanel] Load error:', incRes.error || appRes.error);
    }
    const nextIncidents = incRes.data || [];
    const nextAppeals = appRes.data || [];
    setIncidents(nextIncidents);
    setAppeals(nextAppeals);
    setLoading(false);

    const pendingCount = nextAppeals.filter((a) => a.status === 'pending').length;
    const unreviewedCount = nextIncidents.filter((i) => !i.reviewed_by_admin).length;
    onPendingCountChange?.(pendingCount + unreviewedCount);
  }, [onPendingCountChange]);

  useEffect(() => {
    loadData();
    if (!supabase) return undefined;

    const uid = Math.random().toString(36).slice(2, 8);
    const channel = supabase
      .channel(`admin-mod-panel-${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'moderation_incidents' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'suspension_appeals' }, loadData)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadData]);

  const pendingAppeals = useMemo(
    () => appeals.filter((a) => a.status === 'pending'),
    [appeals]
  );

  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      if (filterType === 'both_users' && inc.involved_parties !== 'both_users') return false;
      if (filterType === 'unreviewed' && inc.reviewed_by_admin) return false;
      if (filterType === 'profanity' && inc.violation_type !== 'profanity' && inc.violation_type !== 'harassment') return false;
      if (filterType === 'off_platform_bypass' && inc.violation_type !== 'off_platform_bypass' && inc.violation_type !== 'mutual_collusion') return false;

      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const sender = profilesById[inc.sender_id];
      const receiver = profilesById[inc.receiver_id];
      return `${inc.original_content || ''} ${inc.ai_reasoning || ''} ${inc.violation_type || ''} ${sender?.full_name || ''} ${sender?.email || ''} ${receiver?.full_name || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [incidents, filterType, search, profilesById]);

  const handleResolveAppeal = async (appealId: string, decision: 'approved' | 'rejected') => {
    if (!supabase || resolvingId) return;
    setResolvingId(appealId);
    const adminNotes = (notesByAppeal[appealId] || '').trim();
    const { data, error } = await supabase.rpc('admin_resolve_moderation_appeal', {
      p_appeal_id: appealId,
      p_decision: decision,
      p_admin_notes: adminNotes,
    });
    setResolvingId(null);

    if (error || !data?.ok) {
      addToast({
        title: tr('Appeal update failed', 'Échec de la mise à jour', 'فشل تحديث الطلب'),
        description: error?.message || data?.error || '',
        type: 'error',
      });
      return;
    }

    addToast({
      title:
        decision === 'approved'
          ? tr('Account Reinstated', 'Compte Réactivé', 'تم إعادة تفعيل الحساب')
          : tr('Ban Confirmed', 'Bannissement Confirmé', 'تم تأكيد الحظر'),
      type: decision === 'approved' ? 'success' : 'info',
    });

    await loadData();
    onAfterChange?.();
  };

  const handleMarkReviewed = async (incidentId: string) => {
    if (!supabase || markingId) return;
    setMarkingId(incidentId);
    const { error } = await supabase
      .from('moderation_incidents')
      .update({ reviewed_by_admin: true })
      .eq('id', incidentId);
    setMarkingId(null);
    if (!error) {
      await loadData();
      onAfterChange?.();
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-xs text-slate-400 gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-[#E84393]" />
        {tr('Loading Chat Security & Appeals...', 'Chargement modération IA...', 'جاري تحميل سجلات الحماية والاعتراضات...')}
      </div>
    );
  }

  const collusionCount = incidents.filter((i) => i.involved_parties === 'both_users').length;

  return (
    <div className="space-y-6">
      {/* Mini Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <SpotlightCard className="p-4">
          <p className="text-[11px] text-slate-400">
            {tr('Blocked AI Incidents', 'Incidents Bloqués IA', 'المخالفات المحظورة')}
          </p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {incidents.length}
          </p>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <p className="text-[11px] text-slate-400">
            {tr('Mutual Collusion Cases (both_users)', 'Collusions Mutuelles', 'حالات التواطؤ المشترك')}
          </p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-rose-400">
            {collusionCount}
          </p>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <p className="text-[11px] text-slate-400">
            {tr('Pending Appeals Queue', 'Recours en Attente', 'الاعتراضات المعلقة')}
          </p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-amber-400">
            {pendingAppeals.length}
          </p>
        </SpotlightCard>
      </div>

      {/* Pending Suspension Appeals */}
      <SpotlightCard innerClassName="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-400" />
            {tr('Suspension & Ban Appeals', 'Recours de Suspension / Bannissement', 'طلبات مراجعة الإيقاف والحظر')}
          </h2>
          <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-0.5 text-[11px] font-mono text-amber-300">
            {pendingAppeals.length} {tr('Pending', 'En attente', 'معلق')}
          </span>
        </div>

        {pendingAppeals.length === 0 ? (
          <p className="text-xs text-slate-400">
            {tr('No pending suspension appeals right now.', 'Aucun recours en attente.', 'لا توجد طلبات اعتراض معلقة حالياً.')}
          </p>
        ) : (
          <div className="space-y-3">
            {pendingAppeals.map((appeal) => {
              const userProf = profilesById[appeal.user_id];
              const linkedIncident = appeal.incident_id
                ? incidents.find((i) => i.id === appeal.incident_id)
                : null;
              const isBusy = resolvingId === appeal.id;

              return (
                <div
                  key={appeal.id}
                  className="rounded-2xl border border-amber-500/30 bg-slate-50/80 dark:bg-[#090B10] p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        src={userProf?.avatar_url}
                        name={userProf?.full_name || userProf?.email || 'U'}
                        sizeClass="w-9 h-9"
                        textClass="font-bold text-xs"
                      />
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {userProf?.full_name || tr('LOOPA Member', 'Membre', 'مستخدم')}
                        </p>
                        <p className="font-mono text-[10px] text-slate-400">
                          {userProf?.email || appeal.user_id} • {tr('Strikes:', 'Infractions:', 'المخالفات:')}{' '}
                          {userProf?.violation_strikes ?? 0}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase ${
                        userProf?.account_status === 'banned'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {userProf?.account_status || 'suspended'}
                    </span>
                  </div>

                  <div className="rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 p-3 space-y-1">
                    <p className="text-[10px] font-mono uppercase text-slate-400">
                      {tr('User Appeal Explanation', 'Explication de l’utilisateur', 'توضيح المستخدم')}
                    </p>
                    <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {appeal.appeal_message}
                    </p>
                  </div>

                  {linkedIncident && (
                    <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-2.5 space-y-1 text-[11px]">
                      <span className="font-mono font-bold text-rose-300">
                        {tr('Triggering Blocked Message:', 'Message bloqué associé :', 'الرسالة المسببة للإيقاف:')}
                      </span>
                      <p className="font-mono text-rose-200 break-words">“{linkedIncident.original_content}”</p>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={notesByAppeal[appeal.id] || ''}
                      onChange={(e) =>
                        setNotesByAppeal((prev) => ({ ...prev, [appeal.id]: e.target.value }))
                      }
                      placeholder={tr('Optional Admin note to send with decision...', 'Note Admin facultative...', 'ملاحظة إدارية اختيارية...')}
                      className="loopa-input flex-1 text-xs"
                    />
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleResolveAppeal(appeal.id, 'approved')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        {tr('Reinstate Account', 'Réactiver', 'إعادة التفعيل')}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleResolveAppeal(appeal.id, 'rejected')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 hover:bg-rose-600 px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        {tr('Confirm Ban', 'Confirmer Ban', 'تأكيد الحظر')}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SpotlightCard>

      {/* AI Moderation Incidents Log */}
      <SpotlightCard innerClassName="p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#E84393]" />
            {tr('AI Chat Security Incidents', 'Incidents Modération Chat IA', 'سجل حوادث مراقبة المحادثات بالذكاء الاصطناعي')}
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr('Search incidents...', 'Rechercher...', 'بحث في الحوادث...')}
                className="rounded-full glass-pill ps-9 pe-3 py-1.5 text-xs focus:outline-none focus:border-[#E84393]"
              />
            </div>

            {(['all', 'both_users', 'off_platform_bypass', 'profanity', 'unreviewed'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilterType(f)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                  filterType === f
                    ? 'bg-loop-gradient text-white'
                    : 'glass-pill text-slate-500 hover:text-[#E84393]'
                }`}
              >
                {f === 'all'
                  ? tr('All', 'Tout', 'الكل')
                  : f === 'both_users'
                    ? tr('Collusion', 'Collusion', 'تواطؤ مشترك')
                    : f === 'off_platform_bypass'
                      ? tr('Bypass', 'Contournement', 'خارج المنصة')
                      : f === 'profanity'
                        ? tr('Profanity', 'Propos', 'ألفاظ')
                        : tr('Unreviewed', 'Non revus', 'غير مراجع')}
              </button>
            ))}
          </div>
        </div>

        {filteredIncidents.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400 flex flex-col items-center gap-2">
            <ShieldCheck className="w-7 h-7 opacity-40 text-emerald-400" />
            <p>{tr('No matching chat security incidents.', 'Aucun incident trouvé.', 'لا توجد حوادث مطابقة.')}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredIncidents.map((inc) => {
              const senderProf = profilesById[inc.sender_id];
              const receiverProf = profilesById[inc.receiver_id];
              const badgeStyle = VIOLATION_BADGE[inc.violation_type] || VIOLATION_BADGE.none;

              return (
                <div
                  key={inc.id}
                  className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#090B10] p-4 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase ${badgeStyle}`}>
                        {inc.violation_type}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold ${
                          inc.involved_parties === 'both_users'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                            : 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {inc.involved_parties === 'both_users' && <Users className="w-3 h-3" />}
                        {inc.involved_parties}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-mono text-indigo-300">
                        <Bot className="w-3 h-3" />
                        {inc.ai_provider} ({Math.round(Number(inc.ai_confidence || 0) * 100)}%)
                      </span>
                      <span className="rounded-full bg-[#F97316]/15 px-2.5 py-0.5 text-[10px] font-mono font-semibold text-[#F97316]">
                        {inc.action_taken}
                      </span>
                    </div>

                    <span dir="ltr" className="text-[10px] font-mono text-slate-400">
                      {inc.created_at ? new Date(inc.created_at).toLocaleString() : ''}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>
                      <strong className="text-slate-700 dark:text-slate-200">
                        {senderProf?.full_name || senderProf?.email || inc.sender_id}
                      </strong>
                      {receiverProf && (
                        <>
                          {' → '}
                          <span className="text-slate-500 dark:text-slate-300">
                            {receiverProf.full_name || receiverProf.email}
                          </span>
                        </>
                      )}
                    </span>

                    {inc.reviewed_by_admin ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400">
                        <CheckCircle2 className="w-3 h-3" /> {tr('Reviewed', 'Examiné', 'تمت المراجعة')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={markingId === inc.id}
                        onClick={() => handleMarkReviewed(inc.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500 hover:text-white px-2.5 py-0.5 text-[10px] font-bold text-emerald-400 transition-colors"
                      >
                        <CheckCheck className="w-3 h-3" />
                        {tr('Mark Reviewed', 'Marquer revu', 'تحديد كمراجع')}
                      </button>
                    )}
                  </div>

                  <div className="rounded-xl bg-white dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 p-3 space-y-1">
                    <p className="font-mono text-rose-500 dark:text-rose-300 break-words">
                      “{inc.original_content}”
                    </p>
                    {inc.ai_reasoning && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {inc.ai_reasoning}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SpotlightCard>
    </div>
  );
};

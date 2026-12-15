import React, { useMemo, useState } from 'react';
import { CalendarOff, CalendarRange, ChevronLeft, ChevronRight, MousePointerClick, Sparkles, Trash2, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export interface BlockedDateRange {
  start_date: string;
  end_date: string;
  days: number;
}

export interface OwnerAvailabilityCalendarProps {
  blockedDates: string[];
  onChangeBlockedDates: (dates: string[]) => void;
}

type BlockMode = 'single' | 'range';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIso(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parseIso(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setHours(0, 0, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

function expandIsoRange(startIso: string, endIso: string): string[] {
  const s = parseIso(startIso);
  const e = parseIso(endIso);
  if (!s || !e) return [];
  const [lo, hi] = s.getTime() <= e.getTime() ? [s, e] : [e, s];
  const out: string[] = [];
  const cur = new Date(lo.getFullYear(), lo.getMonth(), lo.getDate());
  let guard = 0;
  while (cur.getTime() <= hi.getTime() && guard < 366) {
    out.push(toIso(cur));
    cur.setDate(cur.getDate() + 1);
    guard += 1;
  }
  return out;
}

export function mergeBlockedRanges(dates: string[]): BlockedDateRange[] {
  const sorted = Array.from(new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort();
  if (sorted.length === 0) return [];

  const ranges: BlockedDateRange[] = [];
  let start = sorted[0];
  let end = sorted[0];
  let days = 1;

  for (let i = 1; i < sorted.length; i++) {
    const prevDate = parseIso(end)!;
    const curDate = parseIso(sorted[i])!;
    const diffDays = Math.round(
      (Date.UTC(curDate.getFullYear(), curDate.getMonth(), curDate.getDate()) -
        Date.UTC(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate())) /
        86400000
    );
    if (diffDays === 1) {
      end = sorted[i];
      days += 1;
    } else {
      ranges.push({ start_date: start, end_date: end, days });
      start = sorted[i];
      end = sorted[i];
      days = 1;
    }
  }
  ranges.push({ start_date: start, end_date: end, days });
  return ranges;
}

export const OwnerAvailabilityCalendar: React.FC<OwnerAvailabilityCalendarProps> = ({
  blockedDates,
  onChangeBlockedDates,
}) => {
  const { lang, isRtl, t, tr } = useLanguage();

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const todayIso = useMemo(() => toIso(today), [today]);

  const [viewYear, setViewYear] = useState<number>(() => today.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => today.getMonth());
  const [mode, setMode] = useState<BlockMode>('single');
  const [rangeAnchorIso, setRangeAnchorIso] = useState<string | null>(null);
  const [hoveredIso, setHoveredIso] = useState<string | null>(null);

  const blockedSet = useMemo(() => new Set(blockedDates), [blockedDates]);
  const mergedRanges = useMemo(() => mergeBlockedRanges(blockedDates), [blockedDates]);

  const locale = lang === 'ar' ? 'ar-MA' : lang === 'fr' ? 'fr-FR' : 'en-US';

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
        new Date(viewYear, viewMonth, 1)
      ),
    [viewYear, viewMonth, locale]
  );

  const weekdayLabels = useMemo(() => {
    if (lang === 'ar') return ['إث', 'ثل', 'أر', 'خم', 'جم', 'سب', 'أح'];
    if (lang === 'fr') return ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];
    return ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  }, [lang]);

  const calendarCells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const offset = (first.getDay() + 6) % 7; // Monday-first
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<Date | null> = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(viewYear, viewMonth, d);
      dt.setHours(0, 0, 0, 0);
      cells.push(dt);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const isPrevDisabled =
    viewYear < today.getFullYear() || (viewYear === today.getFullYear() && viewMonth <= today.getMonth());

  const handlePrevMonth = () => {
    if (isPrevDisabled) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleDayClick = (iso: string, isPast: boolean) => {
    if (isPast) return;

    if (mode === 'single') {
      const next = new Set(blockedSet);
      if (next.has(iso)) next.delete(iso);
      else next.add(iso);
      onChangeBlockedDates(Array.from(next).sort());
      return;
    }

    // Range Blocking Mode (2-tap start -> end)
    if (!rangeAnchorIso) {
      setRangeAnchorIso(iso);
      return;
    }

    const span = expandIsoRange(rangeAnchorIso, iso);
    const next = new Set(blockedSet);
    // If every date in clicked span is already blocked, unblock the span; otherwise block all
    const allAlreadyBlocked = span.length > 0 && span.every((d) => next.has(d));
    span.forEach((d) => {
      if (d >= todayIso) {
        if (allAlreadyBlocked) next.delete(d);
        else next.add(d);
      }
    });
    setRangeAnchorIso(null);
    setHoveredIso(null);
    onChangeBlockedDates(Array.from(next).sort());
  };

  const handleBlockWeekendsThisMonth = () => {
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const next = new Set(blockedSet);
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(viewYear, viewMonth, d);
      const iso = toIso(dt);
      const dayOfWeek = dt.getDay(); // 0 = Sun, 6 = Sat
      if (iso >= todayIso && (dayOfWeek === 0 || dayOfWeek === 6)) {
        next.add(iso);
      }
    }
    onChangeBlockedDates(Array.from(next).sort());
  };

  const handleClearAll = () => {
    setRangeAnchorIso(null);
    setHoveredIso(null);
    onChangeBlockedDates([]);
  };

  const handleRemoveRange = (range: BlockedDateRange) => {
    const toRemove = new Set(expandIsoRange(range.start_date, range.end_date));
    onChangeBlockedDates(blockedDates.filter((d) => !toRemove.has(d)));
  };

  const formatChipDate = (iso: string) => {
    const dt = parseIso(iso);
    if (!dt) return iso;
    return dt.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const previewSet = useMemo(() => {
    if (mode !== 'range' || !rangeAnchorIso || !hoveredIso) return new Set<string>();
    return new Set(expandIsoRange(rangeAnchorIso, hoveredIso));
  }, [mode, rangeAnchorIso, hoveredIso]);

  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/90 dark:bg-[#0D1017]/90 p-4 space-y-3.5">
      {/* Header + Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-0.5">
          <span className="text-xs font-semibold flex items-center gap-2 text-slate-900 dark:text-white">
            <CalendarOff className="w-4 h-4 text-[#E84393] shrink-0" />
            {t('ownerCalendarTitle') !== 'ownerCalendarTitle'
              ? t('ownerCalendarTitle')
              : tr('Owner Availability Calendar', 'Calendrier de Disponibilité', 'تقويم التوفر للمالك')}
          </span>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {mode === 'single'
              ? tr(
                  'Tap any day to block or unblock it instantly.',
                  'Touchez un jour pour le bloquer ou le libérer.',
                  'اضغط على أي يوم لحجبه أو إتاحته فوراً.'
                )
              : rangeAnchorIso
                ? tr(
                    'Now tap the end date to block the full period.',
                    'Touchez maintenant la date de fin.',
                    'اضغط الآن على تاريخ النهاية لحجب الفترة كاملة.'
                  )
                : tr(
                    'Tap start date, then end date to block a range.',
                    'Touchez début puis fin pour bloquer une période.',
                    'اضغط على تاريخ البداية ثم النهاية لحجب فترة.'
                  )}
          </p>
        </div>

        {/* Mode Toggle: Single Days | Date Range */}
        <div className="inline-flex rounded-xl p-1 bg-white dark:bg-[#131722] border border-slate-200 dark:border-white/10">
          <button
            type="button"
            onClick={() => {
              setMode('single');
              setRangeAnchorIso(null);
              setHoveredIso(null);
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
              mode === 'single'
                ? 'bg-loop-gradient text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MousePointerClick className="w-3 h-3" />
            {tr('Single Days', 'Jours Uniques', 'أيام فردية')}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('range');
              setRangeAnchorIso(null);
              setHoveredIso(null);
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
              mode === 'range'
                ? 'bg-loop-gradient text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CalendarRange className="w-3 h-3" />
            {tr('Date Range', 'Plage de Dates', 'فترة زمنية')}
          </button>
        </div>
      </div>

      {/* Quick Owner Shortcuts */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleBlockWeekendsThisMonth}
            className="inline-flex items-center gap-1 rounded-full bg-white/80 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 hover:border-[#E84393]/50 px-3 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            <Sparkles className="w-3 h-3 text-[#F97316]" />
            {tr('Block Weekends (This Month)', 'Bloquer Week-ends (Ce Mois)', 'حجب عطلات نهاية الأسبوع (هذا الشهر)')}
          </button>
          {blockedDates.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 border border-rose-500/30 hover:bg-rose-500/20 px-3 py-1 text-[11px] font-semibold text-rose-400 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              {tr('Clear All Blocked Days', 'Tout Effacer', 'مسح كل الأيام المحجوبة')}
            </button>
          )}
        </div>

        <span className="font-mono text-[11px] text-slate-400">
          {blockedDates.length}{' '}
          {blockedDates.length === 1
            ? tr('day blocked', 'jour bloqué', 'يوم محجوب')
            : tr('days blocked', 'jours bloqués', 'أيام محجوبة')}
        </span>
      </div>

      {/* Calendar Month Grid */}
      <div className="rounded-2xl bg-white/90 dark:bg-[#090B10]/90 border border-slate-200/80 dark:border-white/10 p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            disabled={isPrevDisabled}
            onClick={handlePrevMonth}
            aria-label={tr('Previous month', 'Mois précédent', 'الشهر السابق')}
            className="w-8 h-8 rounded-xl flex items-center justify-center bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#E84393] hover:text-[#E84393] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-4 h-4 rtl-flip" />
          </button>
          <span className="font-display font-bold text-xs sm:text-sm capitalize text-slate-900 dark:text-white">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label={tr('Next month', 'Mois suivant', 'الشهر التالي')}
            className="w-8 h-8 rounded-xl flex items-center justify-center bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#E84393] hover:text-[#E84393] transition-colors"
          >
            <ChevronRight className="w-4 h-4 rtl-flip" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center">
          {weekdayLabels.map((w) => (
            <span key={w} className="text-[10px] font-mono font-semibold text-slate-400 py-0.5">
              {w}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell) return <div key={`empty-${idx}`} className="h-9" />;

            const iso = toIso(cell);
            const isPast = iso < todayIso;
            const isToday = iso === todayIso;
            const isBlocked = blockedSet.has(iso);
            const isAnchor = rangeAnchorIso === iso;
            const isInPreview = previewSet.has(iso);

            let cellClass =
              'bg-slate-50 dark:bg-[#131722] text-slate-800 dark:text-slate-200 border-slate-200/80 dark:border-white/[0.09] hover:border-[#E84393]/80 hover:bg-[#E84393]/10 cursor-pointer';

            if (isPast) {
              cellClass =
                'bg-slate-200/35 dark:bg-white/[0.02] text-slate-400/50 dark:text-slate-600 border-transparent cursor-not-allowed';
            } else if (isAnchor) {
              cellClass =
                'bg-loop-gradient text-white border-transparent font-bold shadow-[0_4px_14px_rgba(232,67,147,0.38)] cursor-pointer';
            } else if (isInPreview) {
              cellClass =
                'bg-[#E84393]/20 text-[#E84393] dark:text-rose-200 border-[#E84393]/50 border-dashed font-semibold cursor-pointer';
            } else if (isBlocked) {
              cellClass =
                'bg-red-500/20 text-red-400 border-red-500/40 line-through font-semibold hover:bg-red-500/30 cursor-pointer';
            }

            if (isToday && !isAnchor && !isBlocked) {
              cellClass += ' ring-1 ring-emerald-400/60';
            }

            return (
              <button
                key={iso}
                type="button"
                disabled={isPast}
                onMouseEnter={() => {
                  if (!isPast && mode === 'range' && rangeAnchorIso) setHoveredIso(iso);
                }}
                onMouseLeave={() => {
                  if (mode === 'range') setHoveredIso(null);
                }}
                onClick={() => handleDayClick(iso, isPast)}
                title={
                  isPast
                    ? tr('Past date', 'Date passée', 'تاريخ ماضٍ')
                    : isBlocked
                      ? tr('Blocked (tap to unblock)', 'Bloqué (touchez pour libérer)', 'محجوب (اضغط للإلغاء)')
                      : tr('Available (tap to block)', 'Disponible (touchez pour bloquer)', 'متاح (اضغط للحجب)')
                }
                className={`h-9 rounded-xl text-[11px] font-mono border transition-all duration-150 flex items-center justify-center ${cellClass}`}
              >
                {cell.getDate()}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10 text-[10px] font-mono text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/20 border border-emerald-500/40 inline-block" />
            {tr('Available', 'Disponible', 'متاح')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-red-500/25 border border-red-500/45 inline-block" />
            {tr('Blocked by You', 'Bloqué par vous', 'محجوب بواسطتك')}
          </span>
        </div>
      </div>

      {/* Normalized Merged Blocked Periods Chip List */}
      {mergedRanges.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {mergedRanges.map((range) => {
            const isSingle = range.start_date === range.end_date;
            const label = isSingle
              ? formatChipDate(range.start_date)
              : `${formatChipDate(range.start_date)} ${isRtl ? '←' : '→'} ${formatChipDate(range.end_date)}`;
            return (
              <span
                key={`${range.start_date}_${range.end_date}`}
                className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#090B10] border border-red-500/30 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 shadow-sm"
              >
                <span>{label}</span>
                {!isSingle && (
                  <span className="font-mono text-[10px] text-rose-400 font-bold">
                    ({range.days}{' '}
                    {range.days === 1 ? tr('day', 'jour', 'يوم') : tr('days', 'jours', 'أيام')})
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleRemoveRange(range)}
                  aria-label={tr('Remove blocked range', 'Supprimer la période', 'إزالة الفترة المحجوبة')}
                  className="p-0.5 rounded-full text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};

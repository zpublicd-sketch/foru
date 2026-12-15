import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, RotateCcw, AlertTriangle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { ModernDatePicker } from '../ui/ModernDatePicker';

export interface UnavailableDateInfo {
  source: 'booking' | 'owner_block';
  reason: string;
}

export interface SmartCalendarProps {
  itemId: string;
  ownerBlockedDates?: string[];
  startDate: Date | null;
  endDate: Date | null;
  onChangeRange: (start: Date | null, end: Date | null) => void;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatIsoDate(d: Date | null): string {
  if (!d || Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseIsoDate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setHours(0, 0, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

export function differenceInCalendarDays(later: Date, earlier: Date): number {
  const utcA = Date.UTC(later.getFullYear(), later.getMonth(), later.getDate());
  const utcB = Date.UTC(earlier.getFullYear(), earlier.getMonth(), earlier.getDate());
  return Math.round((utcA - utcB) / 86400000);
}

function isSameDay(a: Date | null, b: Date | null): boolean {
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getTodayDate(): Date {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
}

function enumerateIsoBetween(start: Date, end: Date): string[] {
  const list: string[] = [];
  const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const limit = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  let guard = 0;
  while (cur.getTime() <= limit.getTime() && guard < 366) {
    list.push(formatIsoDate(cur));
    cur.setDate(cur.getDate() + 1);
    guard += 1;
  }
  return list;
}

export const SmartCalendar: React.FC<SmartCalendarProps> = React.memo(({
  itemId,
  ownerBlockedDates = [],
  startDate,
  endDate,
  onChangeRange,
}) => {
  const { lang, tr } = useLanguage();
  const { addToast } = useToast();

  const today = useMemo(() => getTodayDate(), []);
  const todayIso = useMemo(() => formatIsoDate(today), [today]);

  const [viewYear, setViewYear] = useState<number>(() => (startDate || today).getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => (startDate || today).getMonth());
  const [hoveredDate, setHoveredDate] = useState<Date | null>(null);
  const [inlineAlert, setInlineAlert] = useState<string>('');
  const [dbUnavailable, setDbUnavailable] = useState<Map<string, UnavailableDateInfo>>(new Map());

  const startRef = useRef(startDate);
  const endRef = useRef(endDate);
  startRef.current = startDate;
  endRef.current = endDate;

  const loadAvailability = useCallback(async () => {
    if (!supabase || !itemId) return;
    const { data, error } = await supabase.rpc('get_item_booked_dates', { p_item_id: itemId });
    if (error || !Array.isArray(data)) return;

    const map = new Map<string, UnavailableDateInfo>();
    for (const row of data) {
      const s = parseIsoDate(row.start_date);
      const e = parseIsoDate(row.end_date || row.start_date);
      if (!s || !e) continue;
      const source: 'booking' | 'owner_block' =
        row.source === 'owner_block' || row.status === 'blocked' ? 'owner_block' : 'booking';
      const reason =
        source === 'owner_block'
          ? tr('Blocked by owner', 'Bloqué par le propriétaire', 'محجوب من طرف المالك')
          : tr('Booked', 'Réservé', 'محجوز');

      for (const iso of enumerateIsoBetween(s, e)) {
        // Bookings take tooltip priority over owner blocks if both exist
        if (!map.has(iso) || source === 'booking') {
          map.set(iso, { source, reason });
        }
      }
    }
    setDbUnavailable(map);
  }, [itemId, tr]);

  // Merge JSONB ownerBlockedDates with normalized DB availability
  const unavailableMap = useMemo(() => {
    const merged = new Map<string, UnavailableDateInfo>(dbUnavailable);
    for (const iso of ownerBlockedDates) {
      if (!merged.has(iso)) {
        merged.set(iso, {
          source: 'owner_block',
          reason: tr('Blocked by owner', 'Bloqué par le propriétaire', 'محجوب من طرف المالك'),
        });
      }
    }
    return merged;
  }, [dbUnavailable, ownerBlockedDates, tr]);

  // Clear current selection if Realtime update causes a conflict
  useEffect(() => {
    if (!startDate || !endDate) return;
    const selectedIsos = enumerateIsoBetween(startDate, endDate);
    const conflict = selectedIsos.some((iso) => unavailableMap.has(iso));
    if (conflict) {
      onChangeRange(null, null);
      setHoveredDate(null);
      const msg = tr(
        'Someone just booked or blocked one of your selected dates. Please pick new dates.',
        'Une de vos dates vient d’être réservée ou bloquée. Veuillez choisir d’autres dates.',
        'تم حجز أو حجب أحد التواريخ المختارة للتو. يرجى اختيار تواريخ جديدة.'
      );
      setInlineAlert(msg);
      addToast({
        title: tr('Calendar Updated Live', 'Calendrier mis à jour', 'تم تحديث التقويم مباشرة'),
        description: msg,
        type: 'error',
      });
    }
  }, [unavailableMap, startDate, endDate, onChangeRange, addToast, tr]);

  // Subscribe via Supabase Realtime on bookings and item_blocked_dates for this item
  useEffect(() => {
    loadAvailability();
    if (!supabase || !itemId) return undefined;

    const uid = Math.random().toString(36).slice(2, 8);
    const channel = supabase
      .channel(`smart-calendar-${itemId}-${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings', filter: `item_id=eq.${itemId}` },
        () => {
          loadAvailability();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'item_blocked_dates', filter: `item_id=eq.${itemId}` },
        () => {
          loadAvailability();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [itemId, loadAvailability]);

  const hasUnavailableBetween = useCallback(
    (a: Date, b: Date): boolean => {
      const [lo, hi] = a.getTime() <= b.getTime() ? [a, b] : [b, a];
      return enumerateIsoBetween(lo, hi).some((iso) => unavailableMap.has(iso));
    },
    [unavailableMap]
  );

  // Deterministic State Machine Click Rules
  const handleDateClick = (clickedDate: Date) => {
    const clickedIso = formatIsoDate(clickedDate);
    if (clickedDate.getTime() < today.getTime() || unavailableMap.has(clickedIso)) {
      return;
    }

    setInlineAlert('');

    // Rule 1: Nothing selected -> select single day [D, D]
    if (!startDate || !endDate) {
      onChangeRange(clickedDate, clickedDate);
      return;
    }

    // Rule 2: Single day currently selected (startDate === endDate)
    if (isSameDay(startDate, endDate)) {
      if (isSameDay(clickedDate, startDate)) {
        // Clicking the same date again -> Deselect
        onChangeRange(null, null);
        setHoveredDate(null);
        return;
      }
      if (clickedDate.getTime() > startDate.getTime()) {
        // Clicking D2 > D -> validate continuity
        if (hasUnavailableBetween(startDate, clickedDate)) {
          setInlineAlert(
            tr(
              'Your selection includes unavailable dates. Please pick continuous available dates.',
              'Votre sélection inclut des dates indisponibles. Choisissez des dates continues.',
              'اختيارك يتضمن تواريخ غير متاحة. يرجى اختيار أيام متتالية متاحة.'
            )
          );
          return;
        }
        onChangeRange(startDate, clickedDate);
        return;
      }
      // Clicking earlier date D0 < D -> start fresh at D0
      onChangeRange(clickedDate, clickedDate);
      return;
    }

    // Rule 3: Multi-day range selected (startDate !== endDate)
    // Clicking ANY available date X immediately resets range to [X, X]
    onChangeRange(clickedDate, clickedDate);
    setHoveredDate(null);
  };

  // Two-way sync from Start Date / End Date inputs
  const handleStartInputChange = (iso: string) => {
    if (!iso) {
      onChangeRange(null, null);
      setInlineAlert('');
      return;
    }
    const parsed = parseIsoDate(iso);
    if (!parsed || parsed.getTime() < today.getTime()) return;
    if (unavailableMap.has(iso)) {
      setInlineAlert(
        tr(
          'That start date is unavailable. Please pick another date.',
          'Cette date de début est indisponible.',
          'تاريخ البداية هذا غير متاح.'
        )
      );
      return;
    }
    setInlineAlert('');
    setViewYear(parsed.getFullYear());
    setViewMonth(parsed.getMonth());
    if (endDate && endDate.getTime() >= parsed.getTime() && !hasUnavailableBetween(parsed, endDate)) {
      onChangeRange(parsed, endDate);
    } else {
      onChangeRange(parsed, parsed);
    }
  };

  const handleEndInputChange = (iso: string) => {
    if (!iso) {
      if (startDate) onChangeRange(startDate, startDate);
      return;
    }
    const parsed = parseIsoDate(iso);
    if (!parsed || parsed.getTime() < today.getTime()) return;
    if (unavailableMap.has(iso)) {
      setInlineAlert(
        tr(
          'That end date is unavailable. Please pick another date.',
          'Cette date de fin est indisponible.',
          'تاريخ النهاية هذا غير متاح.'
        )
      );
      return;
    }
    if (!startDate) {
      setInlineAlert('');
      onChangeRange(parsed, parsed);
      return;
    }
    if (parsed.getTime() < startDate.getTime()) {
      setInlineAlert('');
      onChangeRange(parsed, parsed);
      return;
    }
    if (hasUnavailableBetween(startDate, parsed)) {
      setInlineAlert(
        tr(
          'Your selection includes unavailable dates. Please pick continuous available dates.',
          'Votre sélection inclut des dates indisponibles. Choisissez des dates continues.',
          'اختيارك يتضمن تواريخ غير متاحة. يرجى اختيار أيام متتالية متاحة.'
        )
      );
      return;
    }
    setInlineAlert('');
    onChangeRange(startDate, parsed);
  };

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

  const monthLabel = useMemo(() => {
    const locale = lang === 'fr' ? 'fr-FR' : lang === 'ar' ? 'ar-MA' : 'en-US';
    return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
      new Date(viewYear, viewMonth, 1)
    );
  }, [viewYear, viewMonth, lang]);

  const weekdayLabels = useMemo(() => {
    if (lang === 'fr') return ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];
    if (lang === 'ar') return ['إث', 'ثل', 'أر', 'خم', 'جم', 'سب', 'أح'];
    return ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  }, [lang]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    // Monday-first grid offset (0..6)
    const offset = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<Date | null> = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(viewYear, viewMonth, day);
      d.setHours(0, 0, 0, 0);
      cells.push(d);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const rentalDays = useMemo(() => {
    if (!startDate || !endDate) return 0;
    return Math.max(1, differenceInCalendarDays(endDate, startDate) + 1);
  }, [startDate, endDate]);

  const isSingleDaySelected = Boolean(startDate && endDate && isSameDay(startDate, endDate));
  const previewEnd =
    isSingleDaySelected && hoveredDate && hoveredDate.getTime() > (startDate?.getTime() || 0)
      ? !hasUnavailableBetween(startDate!, hoveredDate)
        ? hoveredDate
        : null
      : null;

  return (
    <div className="space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="space-y-0.5">
          <span className="font-semibold flex items-center gap-1.5 text-slate-900 dark:text-white">
            <CalendarIcon className="w-3.5 h-3.5 text-[#F97316]" />
            {tr('LOOPA Smart Calendar', 'Calendrier Intelligent LOOPA', 'تقويم LOOPA الذكي')}
          </span>
          <p className="text-[10px] text-slate-400">
            {tr(
              'Tap a date to start • Tap again to clear • Tap later date for range',
              'Touchez une date • Retouchez pour effacer • Choisissez la fin',
              'اضغط على يوم للبداية • أعد الضغط للمسح • اختر يوم النهاية'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {startDate && (
            <button
              type="button"
              onClick={() => {
                onChangeRange(null, null);
                setHoveredDate(null);
                setInlineAlert('');
              }}
              className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-white/[0.06] hover:bg-[#E84393]/15 border border-slate-200 dark:border-white/10 hover:border-[#E84393]/40 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-[#E84393] transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              {tr('Clear Dates', 'Effacer', 'مسح التواريخ')}
            </button>
          )}
          <span className="rounded-full bg-slate-100 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 py-1 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200">
            {rentalDays > 0
              ? tr(`${rentalDays} day${rentalDays > 1 ? 's' : ''}`, `${rentalDays} jour${rentalDays > 1 ? 's' : ''}`, `${rentalDays} ${rentalDays === 1 ? 'يوم' : 'أيام'}`)
              : tr('No dates', 'Aucune date', 'بدون تواريخ')}
          </span>
        </div>
      </div>

      {/* Month Grid Card */}
      <div className="rounded-2xl bg-slate-50/90 dark:bg-[#0D1017]/90 border border-slate-200/90 dark:border-white/10 p-3.5 space-y-3 shadow-sm">
        <div className="flex items-center justify-between">
          <button
            type="button"
            disabled={isPrevDisabled}
            onClick={handlePrevMonth}
            aria-label={tr('Previous month', 'Mois précédent', 'الشهر السابق')}
            className="w-8 h-8 rounded-xl flex items-center justify-center bg-white/80 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#E84393] hover:text-[#E84393] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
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
            className="w-8 h-8 rounded-xl flex items-center justify-center bg-white/80 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#E84393] hover:text-[#E84393] transition-colors"
          >
            <ChevronRight className="w-4 h-4 rtl-flip" />
          </button>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {weekdayLabels.map((w) => (
            <span key={w} className="text-[10px] font-mono font-semibold text-slate-400 py-0.5">
              {w}
            </span>
          ))}
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty-${idx}`} className="h-9" />;
            }

            const iso = formatIsoDate(cell);
            const isPast = cell.getTime() < today.getTime();
            const isToday = isSameDay(cell, today);
            const unavailInfo = unavailableMap.get(iso);
            const isUnavailable = Boolean(unavailInfo);
            const isStart = isSameDay(cell, startDate);
            const isEnd = isSameDay(cell, endDate);
            const isBetween =
              Boolean(startDate && endDate) &&
              cell.getTime() > startDate!.getTime() &&
              cell.getTime() < endDate!.getTime();
            const isHoverPreview =
              Boolean(startDate && previewEnd) &&
              cell.getTime() > startDate!.getTime() &&
              cell.getTime() <= previewEnd!.getTime();

            let cellClass =
              'bg-white/90 dark:bg-[#131722] text-slate-800 dark:text-slate-200 border-slate-200/80 dark:border-white/[0.09] hover:border-[#E84393]/80 hover:bg-[#E84393]/10 cursor-pointer';

            if (isPast) {
              cellClass =
                'bg-slate-200/35 dark:bg-white/[0.02] text-slate-400/50 dark:text-slate-600 border-transparent cursor-not-allowed';
            } else if (isUnavailable) {
              cellClass =
                'bg-red-500/20 text-red-400 border-red-500/40 line-through cursor-not-allowed';
            } else if (isStart || isEnd) {
              cellClass =
                'bg-loop-gradient text-white border-transparent font-bold shadow-[0_4px_14px_rgba(232,67,147,0.38)] cursor-pointer';
            } else if (isBetween) {
              cellClass =
                'bg-[#E84393]/20 text-[#E84393] dark:text-rose-200 border-[#E84393]/45 font-semibold cursor-pointer';
            } else if (isHoverPreview) {
              cellClass =
                'bg-[#E84393]/15 text-slate-900 dark:text-white border-[#E84393]/45 border-dashed cursor-pointer';
            }

            if (isToday && !isStart && !isEnd && !isUnavailable) {
              cellClass += ' ring-1 ring-[#F97316]/60';
            }

            return (
              <button
                key={iso}
                type="button"
                disabled={isPast || isUnavailable}
                title={unavailInfo ? unavailInfo.reason : iso}
                onMouseEnter={() => {
                  if (!isPast && !isUnavailable) setHoveredDate(cell);
                }}
                onMouseLeave={() => setHoveredDate(null)}
                onClick={() => handleDateClick(cell)}
                className={`h-9 rounded-xl text-[11px] font-mono border transition-all duration-150 flex items-center justify-center ${cellClass}`}
              >
                {cell.getDate()}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10 text-[10px] font-mono text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-red-500/25 border border-red-500/45 inline-block" />
            {tr('Booked / Blocked', 'Réservé / Bloqué', 'محجوز / غير متاح')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#E84393]/25 border border-[#E84393]/45 inline-block" />
            {tr('In Range', 'Période', 'المدة')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-loop-gradient inline-block" />
            {tr('Start / End', 'Début / Fin', 'البداية / النهاية')}
          </span>
        </div>
      </div>

      {/* Inline Validation Alert */}
      {inlineAlert && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-400 font-medium flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{inlineAlert}</span>
        </div>
      )}

      {/* Two-way Synced Start / End Date Inputs (matching LOOPA ModernDatePicker style) */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
            {tr('Start Date', 'Date de début', 'تاريخ البداية')}
          </label>
          <ModernDatePicker
            min={todayIso}
            value={formatIsoDate(startDate)}
            unavailableDates={unavailableMap}
            allowClear={false}
            placeholder={tr('Pick start', 'Début', 'تاريخ البداية')}
            ariaLabel={tr('Start Date', 'Date de début', 'تاريخ البداية')}
            onChange={(e: any) => handleStartInputChange(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
            {tr('End Date', 'Date de fin', 'تاريخ النهاية')}
          </label>
          <ModernDatePicker
            min={formatIsoDate(startDate) || todayIso}
            value={formatIsoDate(endDate)}
            unavailableDates={unavailableMap}
            allowClear={false}
            placeholder={tr('Pick end', 'Fin', 'تاريخ النهاية')}
            ariaLabel={tr('End Date', 'Date de fin', 'تاريخ النهاية')}
            onChange={(e: any) => handleEndInputChange(e.target.value)}
          />
        </div>
      </div>
    </div>
  );
});

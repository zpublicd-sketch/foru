import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAnchoredPortal } from '../../hooks/useAnchoredPortal';

function parseIsoDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ModernDatePicker({
  value = '',
  onChange,
  min,
  unavailableDates,
  placeholder,
  variant = 'default', // 'default' | 'inline'
  allowClear = true,
  ariaLabel = 'Select date',
  className = '',
}) {
  const { lang, tr } = useLanguage();
  const {
    open,
    closeMenu,
    toggleMenu: handleToggle,
    coords,
    triggerRef,
    popoverRef,
    anchorRef,
  } = useAnchoredPortal({ minWidth: 296, minSpaceBelow: 340, exactWidth: true });

  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const selectedDate = useMemo(() => parseIsoDate(value), [value]);

  const [viewMonth, setViewMonth] = useState(() => {
    const base = parseIsoDate(value) || parseIsoDate(min) || new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  useEffect(() => {
    if (open) {
      const base = parseIsoDate(value) || parseIsoDate(min) || new Date();
      setViewMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    }
  }, [open, value, min]);

  const emitChange = (nextIso) => {
    closeMenu();
    if (onChange) {
      onChange({ target: { value: nextIso } });
    }
  };

  const locale = lang === 'ar' ? 'ar-MA' : lang === 'fr' ? 'fr-FR' : 'en-US';
  const monthLabel = useMemo(
    () =>
      viewMonth.toLocaleDateString(locale, {
        month: 'long',
        year: 'numeric',
      }),
    [viewMonth, locale]
  );

  const formattedValue = useMemo(() => {
    if (!selectedDate) return '';
    return selectedDate.toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }, [selectedDate, locale]);

  const weekdays = useMemo(
    () =>
      lang === 'ar'
        ? ['أحد', 'إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت']
        : lang === 'fr'
          ? ['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa']
          : ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
    [lang]
  );

  const daysGrid = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      const date = new Date(year, month, d);
      const iso = toIsoDate(date);
      const isBeforeMin = Boolean(min && iso < min);
      const isUnavailable = Boolean(
        unavailableDates &&
          (typeof unavailableDates.has === 'function' ? unavailableDates.has(iso) : false)
      );
      cells.push({ day: d, iso, disabled: isBeforeMin || isUnavailable, isUnavailable });
    }
    return cells;
  }, [viewMonth, min, unavailableDates]);

  const tomorrowIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toIsoDate(d);
  }, []);

  const triggerClasses =
    variant === 'inline'
      ? `w-full h-full inline-flex items-center justify-between gap-2 rounded-none px-3 py-2 text-xs sm:text-sm font-medium bg-transparent focus:outline-none transition-colors duration-200 ${
          open
            ? 'text-slate-950 dark:text-white'
            : 'text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white'
        }`
      : `w-full inline-flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm font-medium focus:outline-none transition-all duration-200 border ${
          open
            ? 'bg-white dark:bg-[#121622] border-[#E84393]/70 ring-4 ring-[#E84393]/15 text-slate-900 dark:text-white shadow-sm'
            : 'bg-slate-50/90 dark:bg-[#0D1017]/90 border-slate-200/90 dark:border-white/10 text-slate-800 dark:text-slate-100 hover:border-slate-300 dark:hover:border-white/20'
        }`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={handleToggle}
        className={`${triggerClasses} ${className}`}
      >
        <span className="inline-flex items-center gap-2 min-w-0 truncate">
          <Calendar className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
          <span
            className={`truncate ${
              formattedValue
                ? 'font-mono text-xs text-slate-900 dark:text-white'
                : 'text-slate-400 dark:text-slate-400'
            }`}
          >
            {formattedValue || placeholder || tr('Pick date', 'Choisir date')}
          </span>
        </span>
        {allowClear && formattedValue && (
          <span
            role="button"
            tabIndex={0}
            aria-label={tr('Clear date', 'Effacer la date')}
            onClick={(e) => {
              e.stopPropagation();
              emitChange('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                emitChange('');
              }
            }}
            className="p-0.5 rounded-full text-slate-400 hover:text-[#E84393] hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        )}
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <div
                ref={anchorRef}
                style={{
                  position: coords.position,
                  left: coords.left,
                  top: coords.top,
                  width: coords.width,
                  height: 0,
                }}
                className="z-[95]"
              >
                <motion.div
                  ref={popoverRef}
                  role="dialog"
                  aria-label={ariaLabel}
                  initial={{ opacity: 0, y: coords.openUp ? 6 : -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.97 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  style={coords.openUp ? { position: 'absolute', bottom: 0, left: 0, right: 0 } : undefined}
                  className="rounded-2xl bg-white/95 dark:bg-[#141824]/95 backdrop-blur-2xl border border-slate-200/90 dark:border-white/15 shadow-[0_20px_50px_rgba(15,23,42,0.18)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.65)] p-3.5"
                >
                {/* Header */}
                <div className="flex items-center justify-between mb-3">
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() =>
                      setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))
                    }
                    className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4 rtl-flip" />
                  </button>
                  <span className="font-display font-bold text-sm capitalize text-slate-900 dark:text-white">
                    {monthLabel}
                  </span>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() =>
                      setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))
                    }
                    className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4 rtl-flip" />
                  </button>
                </div>

                {/* Weekdays */}
                <div className="grid grid-cols-7 gap-1 mb-1.5 text-center">
                  {weekdays.map((wd) => (
                    <span
                      key={wd}
                      className="text-[10px] font-mono font-semibold uppercase text-slate-400 py-1"
                    >
                      {wd}
                    </span>
                  ))}
                </div>

                {/* Days */}
                <div className="grid grid-cols-7 gap-1">
                  {daysGrid.map((cell, idx) => {
                    if (!cell) return <span key={`empty-${idx}`} />;
                    const isSelected = cell.iso === value;
                    const isToday = cell.iso === todayIso;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        disabled={cell.disabled}
                        onClick={() => emitChange(cell.iso)}
                        className={`h-8 rounded-xl text-xs font-mono transition-all ${
                          cell.isUnavailable
                            ? 'bg-red-500/20 text-red-400 line-through cursor-not-allowed'
                            : cell.disabled
                              ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                              : isSelected
                                ? 'bg-loop-gradient text-white font-bold shadow-sm'
                                : isToday
                                  ? 'bg-[#E84393]/15 text-[#E84393] dark:text-rose-300 font-bold hover:bg-[#E84393]/20'
                                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>

                {/* Quick Actions Footer */}
                <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    {(!min || todayIso >= min) && (
                      <button
                        type="button"
                        onClick={() => emitChange(todayIso)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 font-semibold hover:text-[#E84393] transition-colors"
                      >
                        {tr('Today', 'Aujourd’hui')}
                      </button>
                    )}
                    {(!min || tomorrowIso >= min) && (
                      <button
                        type="button"
                        onClick={() => emitChange(tomorrowIso)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 font-semibold hover:text-[#E84393] transition-colors"
                      >
                        {tr('Tomorrow', 'Demain')}
                      </button>
                    )}
                  </div>
                  {allowClear && value && (
                    <button
                      type="button"
                      onClick={() => emitChange('')}
                      className="px-2 py-1 rounded-lg text-slate-500 hover:text-rose-500 font-semibold transition-colors"
                    >
                      {tr('Clear', 'Effacer')}
                    </button>
                  )}
                </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

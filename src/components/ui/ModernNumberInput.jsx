import React from 'react';
import { Minus, Plus } from 'lucide-react';

/**
 * Custom styled numeric stepper input matching LOOPA's design language
 * without browser-default spinner boxes.
 */
export function ModernNumberInput({
  value,
  onChange,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  inputStep = 1,
  unit = '',
  compact = false,
  ariaLabel = 'Number input',
  className = '',
}) {
  const numVal = Number(value);
  const safeNum = Number.isFinite(numVal) ? numVal : min;

  const adjust = (delta) => {
    const next = Math.min(max, Math.max(min, safeNum + delta));
    onChange?.(next);
  };

  return (
    <div
      className={`group flex items-center justify-between rounded-2xl bg-slate-50/90 dark:bg-[#0D1017]/90 border border-slate-200/90 dark:border-white/10 transition-all duration-200 hover:border-slate-300 dark:hover:border-white/20 focus-within:bg-white dark:focus-within:bg-[#121622] focus-within:border-[#E84393]/70 focus-within:ring-4 focus-within:ring-[#E84393]/15 ${
        compact ? 'px-1.5 py-1 gap-1' : 'px-2 py-1.5 gap-1.5'
      } ${className}`}
    >
      <button
        type="button"
        onClick={() => adjust(-step)}
        disabled={safeNum <= min}
        aria-label={`Decrease ${ariaLabel}`}
        className={`inline-flex items-center justify-center rounded-xl bg-slate-200/70 dark:bg-white/[0.07] text-slate-600 dark:text-slate-300 hover:bg-[#E84393]/15 hover:text-[#E84393] dark:hover:text-white transition-colors disabled:opacity-35 disabled:pointer-events-none shrink-0 ${
          compact ? 'w-6 h-6' : 'w-7 h-7'
        }`}
      >
        <Minus className="w-3.5 h-3.5" />
      </button>

      <div dir="ltr" className="flex items-baseline justify-center gap-1 min-w-0 flex-1">
        <input
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={inputStep}
          value={value}
          aria-label={ariaLabel}
          onChange={(e) => {
            const raw = e.target.value;
            onChange?.(raw === '' ? '' : Number(raw));
          }}
          className={`w-full min-w-[42px] bg-transparent text-center font-mono font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none ${
            compact ? 'text-xs' : 'text-sm'
          }`}
        />
        {unit && (
          <span className="text-[10px] font-mono font-semibold text-slate-400 shrink-0 select-none">
            {unit}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={() => adjust(step)}
        disabled={safeNum >= max}
        aria-label={`Increase ${ariaLabel}`}
        className={`inline-flex items-center justify-center rounded-xl bg-slate-200/70 dark:bg-white/[0.07] text-slate-600 dark:text-slate-300 hover:bg-[#E84393]/15 hover:text-[#E84393] dark:hover:text-white transition-colors disabled:opacity-35 disabled:pointer-events-none shrink-0 ${
          compact ? 'w-6 h-6' : 'w-7 h-7'
        }`}
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

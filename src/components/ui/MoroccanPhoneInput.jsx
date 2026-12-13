import React from 'react';
import { Phone } from 'lucide-react';
import { extractMoroccanLocalDigits } from '../../utils/loopaLogic';

/**
 * Moroccan phone input with a permanent, non-removable `+212` prefix.
 * Accepts local input starting with `06`, `6`, `07`, or `7`.
 */
export function MoroccanPhoneInput({
  value = '',
  onChange,
  required = false,
  placeholder = '06 12 34 56 78',
  ariaLabel = 'Moroccan phone number',
  className = '',
}) {
  const localDigits = extractMoroccanLocalDigits(value);

  const handleChange = (e) => {
    const clean = extractMoroccanLocalDigits(e.target.value);
    if (onChange) {
      onChange(clean ? `+212${clean}` : '');
    }
  };

  return (
    <div
      dir="ltr"
      className={`loopa-input p-0 overflow-hidden flex items-center focus-within:bg-white dark:focus-within:bg-[#121622] focus-within:border-[#E84393]/70 focus-within:ring-4 focus-within:ring-[#E84393]/15 ${className}`}
    >
      <span className="inline-flex items-center gap-1.5 ps-3.5 pe-2.5 py-2.5 text-sm font-mono font-semibold text-slate-600 dark:text-slate-300 border-e border-slate-200/80 dark:border-white/10 select-none shrink-0 bg-slate-100/70 dark:bg-white/[0.04]">
        <Phone className="w-3.5 h-3.5 text-[#F97316]" />
        <span>+212</span>
      </span>
      <input
        type="tel"
        inputMode="numeric"
        required={required}
        value={localDigits}
        onChange={handleChange}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
      />
    </div>
  );
}

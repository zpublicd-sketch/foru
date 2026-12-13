import React from 'react';

export function ModernRange({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  className = '',
  ariaLabel,
  ...props
}) {
  const numMin = Number(min);
  const numMax = Number(max);
  const numVal = Number(value);
  const pct = numMax > numMin
    ? Math.min(100, Math.max(0, ((numVal - numMin) / (numMax - numMin)) * 100))
    : 0;

  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={onChange}
      aria-label={ariaLabel}
      style={{ '--range-pct': `${pct}%` }}
      className={`loopa-range ${className}`}
      {...props}
    />
  );
}

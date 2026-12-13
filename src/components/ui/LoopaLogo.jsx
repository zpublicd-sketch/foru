import React from 'react';

export function LoopaLogo({ size = 34, showWordmark = true, className = '', wordmarkClassName = '' }) {
  return (
    <span dir="ltr" className={`inline-flex items-center justify-center ${showWordmark ? 'gap-2.5' : ''} select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="block shrink-0"
      >
        <defs>
          <linearGradient id="loopaGrad" x1="4" y1="6" x2="44" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E84393" />
            <stop offset="100%" stopColor="#F97316" />
          </linearGradient>
        </defs>
        <circle cx="24" cy="24" r="21" stroke="url(#loopaGrad)" strokeWidth="2.5" strokeOpacity="0.22" />
        {/* Upper Twin Arrow */}
        <path
          d="M11.5 22.5C12.3 15.6 18.2 10.5 25.2 10.5C30.4 10.5 34.9 13.3 37.2 17.5"
          stroke="url(#loopaGrad)"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M38.5 11.5L38 18.4L31.2 17.6"
          stroke="url(#loopaGrad)"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Lower Twin Arrow */}
        <path
          d="M36.5 25.5C35.7 32.4 29.8 37.5 22.8 37.5C17.6 37.5 13.1 34.7 10.8 30.5"
          stroke="url(#loopaGrad)"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M9.5 36.5L10 29.6L16.8 30.4"
          stroke="url(#loopaGrad)"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="24" r="3.2" fill="url(#loopaGrad)" />
      </svg>
      {showWordmark && (
        <span
          style={{ fontFamily: "'Syne', 'Plus Jakarta Sans', sans-serif" }}
          className={`font-display font-extrabold tracking-[-0.04em] text-xl leading-none ${
            wordmarkClassName || 'text-slate-900 dark:text-white'
          }`}
        >
          LOOPA
        </span>
      )}
    </span>
  );
}

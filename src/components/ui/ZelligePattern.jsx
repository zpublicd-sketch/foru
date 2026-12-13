import React, { useId } from 'react';

export function ZelligePattern({ className = '', position = 'top-right', opacity }) {
  const uid = useId().replace(/:/g, '');
  const maskGradId = `zelligeMask-${uid}`;
  const fadeMaskId = `zelligeFade-${uid}`;

  const posClasses = {
    'top-right': 'top-0 right-0',
    'top-left': 'top-0 left-0 -scale-x-100',
    'bottom-right': 'bottom-0 right-0 -scale-y-100',
    'bottom-left': 'bottom-0 left-0 -scale-x-100 -scale-y-100',
  };

  return (
    <svg
      viewBox="0 0 280 280"
      fill="none"
      aria-hidden="true"
      style={opacity !== undefined ? { opacity } : undefined}
      className={`pointer-events-none select-none absolute ${posClasses[position] || posClasses['top-right']} ${className}`}
    >
      <defs>
        <radialGradient id={maskGradId} cx="85%" cy="15%" r="85%">
          <stop offset="0%" stopColor="white" stopOpacity="1" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id={fadeMaskId}>
          <rect width="280" height="280" fill={`url(#${maskGradId})`} />
        </mask>
      </defs>
      <g mask={`url(#${fadeMaskId})`} stroke="currentColor" strokeWidth="1">
        {/* 8-pointed Moroccan Khatam star geometry */}
        <polygon points="200,20 225,75 280,100 225,125 200,180 175,125 120,100 175,75" />
        <rect x="143" y="43" width="114" height="114" transform="rotate(45 200 100)" />
        <rect x="143" y="43" width="114" height="114" />
        <circle cx="200" cy="100" r="36" />
        <circle cx="200" cy="100" r="76" strokeDasharray="3 5" />
        <polygon points="80,120 98,162 140,180 98,198 80,240 62,198 20,180 62,162" />
        <rect x="38" y="138" width="84" height="84" transform="rotate(45 80 180)" />
        <line x1="0" y1="100" x2="280" y2="100" strokeOpacity="0.4" />
        <line x1="200" y1="0" x2="200" y2="280" strokeOpacity="0.4" />
      </g>
    </svg>
  );
}

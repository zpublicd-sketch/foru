import React, { useId } from 'react';
import { BRAND } from '../theme/brand';

interface LoopaBrandMarkProps {
  iconSize?: number;
  fontSize?: number;
  showWordmark?: boolean;
  gap?: number;
  iconRotationDeg?: number;
  shimmerProgress?: number; // -0.4 to 1.4 for light sweep across wordmark
  ringPulse?: number; // 0 to 1
  subtitle?: string;
}

/**
 * Strictly LTR-locked LOOPA brand logo ([Icon] LOOPA) matching src/components/ui/LoopaLogo.jsx.
 */
export const LoopaBrandMark: React.FC<LoopaBrandMarkProps> = ({
  iconSize = 72,
  fontSize = 54,
  showWordmark = true,
  gap = 20,
  iconRotationDeg = 0,
  shimmerProgress,
  ringPulse = 0,
  subtitle,
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `loopaLogoGrad-${uid}`;

  return (
    <div
      dir="ltr"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap,
        userSelect: 'none',
        direction: 'ltr',
      }}
    >
      {/* Twin-Arrow Circular Emblem */}
      <div
        style={{
          position: 'relative',
          width: iconSize,
          height: iconSize,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {ringPulse > 0 && (
          <div
            style={{
              position: 'absolute',
              inset: -iconSize * 0.18,
              borderRadius: '9999px',
              background:
                'radial-gradient(circle, rgba(232,67,147,0.34) 0%, rgba(249,115,22,0.16) 45%, transparent 72%)',
              opacity: 0.45 + 0.55 * ringPulse,
              transform: `scale(${0.94 + 0.1 * ringPulse})`,
              filter: 'blur(12px)',
            }}
          />
        )}
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{
            display: 'block',
            transform: `rotate(${iconRotationDeg}deg)`,
          }}
        >
          <defs>
            <linearGradient id={gradId} x1="4" y1="6" x2="44" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E84393" />
              <stop offset="100%" stopColor="#F97316" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="21" stroke={`url(#${gradId})`} strokeWidth="2.5" strokeOpacity="0.28" />
          {/* Upper Twin Arrow */}
          <path
            d="M11.5 22.5C12.3 15.6 18.2 10.5 25.2 10.5C30.4 10.5 34.9 13.3 37.2 17.5"
            stroke={`url(#${gradId})`}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M38.5 11.5L38 18.4L31.2 17.6"
            stroke={`url(#${gradId})`}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Lower Twin Arrow */}
          <path
            d="M36.5 25.5C35.7 32.4 29.8 37.5 22.8 37.5C17.6 37.5 13.1 34.7 10.8 30.5"
            stroke={`url(#${gradId})`}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M9.5 36.5L10 29.6L16.8 30.4"
            stroke={`url(#${gradId})`}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="24" r="3.2" fill={`url(#${gradId})`} />
        </svg>
      </div>

      {showWordmark && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
          <div style={{ position: 'relative', overflow: 'hidden', lineHeight: 1 }}>
            <span
              style={{
                fontFamily: BRAND.fonts.display,
                fontWeight: 800,
                fontSize,
                letterSpacing: '-0.04em',
                lineHeight: 0.96,
                color: '#FFFFFF',
                display: 'inline-block',
              }}
            >
              {BRAND.name}
            </span>
            {typeof shimmerProgress === 'number' && (
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  fontFamily: BRAND.fonts.display,
                  fontWeight: 800,
                  fontSize,
                  letterSpacing: '-0.04em',
                  lineHeight: 0.96,
                  backgroundImage: `linear-gradient(110deg, transparent ${(shimmerProgress - 0.18) * 100}%, rgba(255,255,255,0.92) ${shimmerProgress * 100}%, rgba(249,115,22,0.75) ${(shimmerProgress + 0.08) * 100}%, transparent ${(shimmerProgress + 0.22) * 100}%)`,
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  backgroundClip: 'text',
                  pointerEvents: 'none',
                }}
              >
                {BRAND.name}
              </span>
            )}
          </div>
          {subtitle && (
            <span
              style={{
                marginTop: 6,
                fontFamily: BRAND.fonts.mono,
                fontSize: Math.max(11, Math.round(fontSize * 0.23)),
                letterSpacing: '0.18em',
                textTransform: 'uppercase',
                color: BRAND.colors.slate400,
              }}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

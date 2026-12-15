import React, { useId } from 'react';
import { AbsoluteFill } from 'remotion';
import { BRAND } from '../theme/brand';

interface ZelligeCornerProps {
  position: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
  size?: number;
  color?: string;
  opacity?: number;
}

export const ZelligeCorner: React.FC<ZelligeCornerProps> = ({
  position,
  size = 340,
  color = '#FFFFFF',
  opacity = 0.06,
}) => {
  const uid = useId().replace(/:/g, '');
  const maskGradId = `zelligeMask-${uid}`;
  const fadeMaskId = `zelligeFade-${uid}`;

  const transforms: Record<ZelligeCornerProps['position'], React.CSSProperties> = {
    'top-right': { top: 0, right: 0 },
    'top-left': { top: 0, left: 0, transform: 'scaleX(-1)' },
    'bottom-right': { bottom: 0, right: 0, transform: 'scaleY(-1)' },
    'bottom-left': { bottom: 0, left: 0, transform: 'scale(-1, -1)' },
  };

  return (
    <svg
      viewBox="0 0 280 280"
      fill="none"
      style={{
        position: 'absolute',
        width: size,
        height: size,
        opacity,
        color,
        pointerEvents: 'none',
        ...transforms[position],
      }}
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
      <g mask={`url(#${fadeMaskId})`} stroke="currentColor" strokeWidth="1.1">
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
};

interface AmbientBackdropProps {
  /** Periodic phase in radians (0 .. 2*PI) for seamless loops or continuous motion */
  phase: number;
  /** Subtle grid opacity */
  gridOpacity?: number;
  /** Show subtle Moroccan Zellige geometric corners */
  showZellige?: boolean;
}

export const AmbientBackdrop: React.FC<AmbientBackdropProps> = ({
  phase,
  gridOpacity = 0.055,
  showZellige = true,
}) => {
  const orb1X = Math.cos(phase) * 90;
  const orb1Y = Math.sin(phase) * 65;
  const orb2X = Math.cos(phase + Math.PI * 0.65) * 110;
  const orb2Y = Math.sin(phase + Math.PI * 0.65) * 80;
  const orb3X = Math.sin(phase * 1.0) * 85;
  const orb3Y = Math.cos(phase * 1.0) * 55;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: BRAND.colors.obsidian,
        overflow: 'hidden',
      }}
    >
      {/* Subtle architectural grid texture */}
      <AbsoluteFill
        style={{
          backgroundImage: `
            linear-gradient(to right, rgba(255,255,255,${gridOpacity}) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255,255,255,${gridOpacity}) 1px, transparent 1px)
          `,
          backgroundSize: '64px 64px',
          maskImage: 'radial-gradient(ellipse 80% 75% at 50% 50%, black 45%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 80% 75% at 50% 50%, black 45%, transparent 100%)',
        }}
      />

      {/* Ambient LOOPA Brand Orbs (Rose, Amber, Emerald) */}
      <div
        style={{
          position: 'absolute',
          top: '-18%',
          left: '-10%',
          width: 780,
          height: 780,
          borderRadius: '9999px',
          background: 'radial-gradient(circle, rgba(232,67,147,0.24) 0%, rgba(232,67,147,0.06) 48%, transparent 72%)',
          transform: `translate3d(${orb1X}px, ${orb1Y}px, 0)`,
          filter: 'blur(40px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: '18%',
          right: '-14%',
          width: 740,
          height: 740,
          borderRadius: '9999px',
          background: 'radial-gradient(circle, rgba(249,115,22,0.22) 0%, rgba(249,115,22,0.05) 50%, transparent 72%)',
          transform: `translate3d(${orb2X}px, ${orb2Y}px, 0)`,
          filter: 'blur(44px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: '-22%',
          left: '24%',
          width: 700,
          height: 700,
          borderRadius: '9999px',
          background: 'radial-gradient(circle, rgba(16,185,129,0.16) 0%, rgba(16,185,129,0.04) 50%, transparent 72%)',
          transform: `translate3d(${orb3X}px, ${orb3Y}px, 0)`,
          filter: 'blur(48px)',
        }}
      />

      {showZellige && (
        <>
          <ZelligeCorner position="top-right" size={340} color={BRAND.colors.rose} opacity={0.09} />
          <ZelligeCorner position="bottom-left" size={320} color={BRAND.colors.amber} opacity={0.07} />
        </>
      )}

      {/* Soft edge vignette */}
      <AbsoluteFill
        style={{
          background: 'radial-gradient(circle at 50% 50%, transparent 55%, rgba(5,6,10,0.65) 100%)',
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};

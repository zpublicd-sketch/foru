import React from 'react';
import { Img, staticFile } from 'remotion';
import { BRAND } from '../theme/brand';

interface QRCodeCardProps {
  size?: number;
  padding?: number;
  scanProgress?: number; // 0..1 continuous position for scan beam
  cornerPulse?: number; // 0..1
  elevationY?: number;
  label?: string;
}

/**
 * High-contrast, camera-ready QR code card.
 * Guardrails: zero warp, zero blur, zero 3D perspective tilt, and generous white quiet-zone padding.
 */
export const QRCodeCard: React.FC<QRCodeCardProps> = ({
  size = 280,
  padding = 22,
  scanProgress = 0.5,
  cornerPulse = 0.5,
  elevationY = 0,
  label,
}) => {
  const outerSize = size + padding * 2;
  const bracketSize = 26;
  const bracketOffset = -12;
  const bracketColor = cornerPulse > 0.5 ? BRAND.colors.rose : BRAND.colors.amber;
  const scanTop = padding + scanProgress * (size - 6);

  return (
    <div
      style={{
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'center',
        transform: `translateY(${elevationY}px)`,
      }}
    >
      <div
        style={{
          position: 'relative',
          width: outerSize,
          height: outerSize,
          padding,
          borderRadius: 28,
          backgroundColor: '#FFFFFF',
          boxShadow:
            '0 24px 64px rgba(0,0,0,0.55), 0 0 42px rgba(232,67,147,0.22), inset 0 0 0 1px rgba(255,255,255,0.9)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Crisp QR Code Image with Quiet Zone */}
        <Img
          src={staticFile('qr-code.jpg')}
          style={{
            width: size,
            height: size,
            display: 'block',
            objectFit: 'contain',
            borderRadius: 10,
          }}
        />

        {/* Translucent Optical Scan Line (subtle enough to never obscure finder squares) */}
        <div
          style={{
            position: 'absolute',
            left: padding + 6,
            right: padding + 6,
            top: scanTop,
            height: 4,
            borderRadius: 9999,
            background: 'linear-gradient(90deg, transparent 0%, rgba(232,67,147,0.75) 25%, rgba(249,115,22,0.85) 50%, rgba(232,67,147,0.75) 75%, transparent 100%)',
            boxShadow: '0 0 18px rgba(232,67,147,0.6)',
            opacity: 0.55,
            pointerEvents: 'none',
          }}
        />

        {/* Animated Corner-Bracket Focus Frame */}
        {[
          { top: bracketOffset, left: bracketOffset, borderTopWidth: 3.5, borderLeftWidth: 3.5, borderTopLeftRadius: 14 },
          { top: bracketOffset, right: bracketOffset, borderTopWidth: 3.5, borderRightWidth: 3.5, borderTopRightRadius: 14 },
          { bottom: bracketOffset, left: bracketOffset, borderBottomWidth: 3.5, borderLeftWidth: 3.5, borderBottomLeftRadius: 14 },
          { bottom: bracketOffset, right: bracketOffset, borderBottomWidth: 3.5, borderRightWidth: 3.5, borderBottomRightRadius: 14 },
        ].map((corner, idx) => (
          <div
            key={idx}
            style={{
              position: 'absolute',
              width: bracketSize,
              height: bracketSize,
              borderStyle: 'solid',
              borderWidth: 0,
              borderColor: bracketColor,
              opacity: 0.72 + 0.28 * cornerPulse,
              transform: `scale(${0.97 + 0.05 * cornerPulse})`,
              pointerEvents: 'none',
              ...corner,
            }}
          />
        ))}
      </div>

      {label && (
        <div
          style={{
            marginTop: 18,
            padding: '7px 18px',
            borderRadius: 9999,
            background: 'rgba(23, 26, 35, 0.85)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            fontFamily: BRAND.fonts.mono,
            fontSize: 13,
            fontWeight: 600,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: BRAND.colors.slate200,
          }}
        >
          {label}
        </div>
      )}
    </div>
  );
};

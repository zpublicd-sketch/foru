import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
// Optional Audio Hook: uncomment after placing a seamless loop MP3 in /video-studio/public/audio/
// import { Audio, staticFile } from 'remotion';
import { QrCode, Sparkles } from 'lucide-react';
import { BRAND } from '../theme/brand';
import { LoopaBrandMark } from '../components/LoopaBrandMark';
import { AmbientBackdrop } from '../components/ZelligeBackdrop';
import { QRCodeCard } from '../components/QRCodeCard';

const PARTICLES = [
  { baseX: 0.12, baseY: 0.2, size: 10, rx: 28, ry: 22, phaseOffset: 0.2, color: BRAND.colors.rose },
  { baseX: 0.86, baseY: 0.24, size: 12, rx: 32, ry: 26, phaseOffset: 1.4, color: BRAND.colors.amber },
  { baseX: 0.18, baseY: 0.78, size: 9, rx: 24, ry: 30, phaseOffset: 2.7, color: BRAND.colors.ecoLight },
  { baseX: 0.84, baseY: 0.76, size: 11, rx: 30, ry: 20, phaseOffset: 3.9, color: BRAND.colors.rose },
  { baseX: 0.5, baseY: 0.12, size: 8, rx: 36, ry: 16, phaseOffset: 5.0, color: BRAND.colors.gold },
  { baseX: 0.52, baseY: 0.88, size: 8, rx: 34, ry: 18, phaseOffset: 0.9, color: BRAND.colors.eco },
];

export const LogoQRLoop: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames, width, height } = useVideoConfig();

  // Strict periodic phase: theta in [0, 2*PI)
  const progress = frame / durationInFrames;
  const theta = progress * Math.PI * 2;
  const isLandscape = width > height;

  // Periodic animations (100% identical at progress=0 and progress=1)
  const logoBreathScale = 1 + Math.sin(theta) * 0.024;
  const logoRingRotation = progress * 360; // Exact 360 deg per loop
  const logoRingPulse = (Math.sin(theta * 2) + 1) * 0.5;
  const iconMicroTilt = Math.sin(theta) * 5;

  // Left-to-right metallic shimmer during first half of loop, hidden while resetting in second half
  const shimmerActive = Math.sin(theta) > 0;
  const shimmerPos = shimmerActive ? 0.5 - 0.85 * Math.cos(theta) : -1;

  // QR floating elevation + corner bracket pulse + scan line
  const qrElevationY = Math.sin(theta + Math.PI * 0.5) * 7;
  const qrCornerPulse = (Math.sin(theta * 2) + 1) * 0.5;
  const qrScanProgress = (1 - Math.cos(theta * 2)) * 0.5;

  // Subtle glass card border glow shift
  const cardGlowOpacity = 0.22 + 0.12 * Math.sin(theta);

  return (
    <AbsoluteFill style={{ backgroundColor: BRAND.colors.obsidian }}>
      {/* Optional Seamless Audio Loop Hook:
      <Audio src={staticFile('audio/loop-ambient.mp3')} volume={0.35} loop />
      */}

      <AmbientBackdrop phase={theta} gridOpacity={0.05} showZellige />

      {/* Periodic Floating Light Particles */}
      {PARTICLES.map((p, idx) => {
        const x = p.baseX * width + Math.cos(theta + p.phaseOffset) * p.rx;
        const y = p.baseY * height + Math.sin(theta + p.phaseOffset) * p.ry;
        const opacity = 0.28 + 0.42 * ((Math.sin(theta * 2 + p.phaseOffset) + 1) * 0.5);
        const scale = 0.85 + 0.35 * ((Math.cos(theta + p.phaseOffset) + 1) * 0.5);
        return (
          <div
            key={idx}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: p.size,
              height: p.size,
              borderRadius: 9999,
              backgroundColor: p.color,
              opacity,
              transform: `translate(-50%, -50%) scale(${scale})`,
              filter: 'blur(2.5px)',
              pointerEvents: 'none',
            }}
          />
        );
      })}

      {/* Safe-margin Centerpiece Showcase Container (>= 8% margin) */}
      <AbsoluteFill
        style={{
          padding: isLandscape ? '88px 156px' : '88px 88px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: isLandscape ? 36 : 30,
        }}
      >
        {/* Cohesive Glassmorphic Showcase Card */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            maxWidth: isLandscape ? 1320 : 840,
            padding: isLandscape ? '56px 68px' : '46px 44px',
            borderRadius: 40,
            background: 'rgba(23, 26, 35, 0.72)',
            backdropFilter: 'blur(24px)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            boxShadow: `0 32px 90px rgba(0, 0, 0, 0.6), 0 0 70px rgba(232, 67, 147, ${cardGlowOpacity}), inset 0 1px 0 rgba(255, 255, 255, 0.12)`,
            display: 'flex',
            flexDirection: isLandscape ? 'row' : 'column',
            alignItems: 'center',
            justifyContent: isLandscape ? 'space-between' : 'center',
            gap: isLandscape ? 64 : 38,
          }}
        >
          {/* BRAND LOGO SECTION */}
          <div
            style={{
              flex: isLandscape ? 1 : undefined,
              display: 'flex',
              flexDirection: 'column',
              alignItems: isLandscape ? 'flex-start' : 'center',
              textAlign: isLandscape ? 'left' : 'center',
              position: 'relative',
            }}
          >
            {/* Orbital Accent Ring behind Logo */}
            <div
              style={{
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '18px 28px',
                borderRadius: 32,
                transform: `scale(${logoBreathScale})`,
              }}
            >
              <svg
                width={isLandscape ? 430 : 380}
                height={isLandscape ? 150 : 140}
                viewBox="0 0 420 150"
                fill="none"
                style={{
                  position: 'absolute',
                  pointerEvents: 'none',
                  opacity: 0.48,
                }}
              >
                <defs>
                  <linearGradient id="loopOrbitalStroke" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#E84393" />
                    <stop offset="50%" stopColor="#F97316" />
                    <stop offset="100%" stopColor="#10B981" />
                  </linearGradient>
                </defs>
                <rect
                  x="4"
                  y="4"
                  width="412"
                  height="142"
                  rx="71"
                  stroke="url(#loopOrbitalStroke)"
                  strokeWidth="1.5"
                  strokeDasharray="8 10"
                  strokeDashoffset={-progress * 180}
                />
              </svg>

              {/* Rotating Subtle Emblem Halo */}
              <div
                style={{
                  position: 'absolute',
                  left: isLandscape ? 22 : 16,
                  width: 94,
                  height: 94,
                  borderRadius: 9999,
                  border: '1.5px dashed rgba(249, 115, 22, 0.35)',
                  transform: `rotate(${logoRingRotation}deg)`,
                  pointerEvents: 'none',
                }}
              />

              <LoopaBrandMark
                iconSize={isLandscape ? 78 : 72}
                fontSize={isLandscape ? 66 : 60}
                gap={20}
                iconRotationDeg={iconMicroTilt}
                shimmerProgress={shimmerActive ? shimmerPos : undefined}
                ringPulse={logoRingPulse}
              />
            </div>

            {/* Tagline + Value Prop */}
            <div
              style={{
                marginTop: isLandscape ? 26 : 16,
                display: 'flex',
                flexDirection: 'column',
                alignItems: isLandscape ? 'flex-start' : 'center',
                gap: 10,
              }}
            >
              <div
                style={{
                  fontFamily: BRAND.fonts.display,
                  fontSize: isLandscape ? 36 : 30,
                  fontWeight: 800,
                  letterSpacing: '-0.03em',
                  color: '#FFFFFF',
                  lineHeight: 1.08,
                }}
              >
                {BRAND.headlineLead}{' '}
                <span
                  style={{
                    backgroundImage: BRAND.gradients.loopText,
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    backgroundClip: 'text',
                  }}
                >
                  {BRAND.headlineAccent}
                </span>
              </div>

              <div
                style={{
                  fontFamily: BRAND.fonts.sans,
                  fontSize: isLandscape ? 20 : 18,
                  fontWeight: 500,
                  color: BRAND.colors.slate300,
                }}
              >
                {BRAND.tagline}
              </div>

              <div
                style={{
                  marginTop: 6,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 16px',
                  borderRadius: 9999,
                  background: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.28)',
                  fontFamily: BRAND.fonts.mono,
                  fontSize: 13,
                  fontWeight: 600,
                  color: BRAND.colors.ecoLight,
                }}
              >
                <Sparkles size={14} />
                <span>Save up to 80% • Escrow &amp; OTP Protected</span>
              </div>
            </div>
          </div>

          {/* Subtle Glass Divider */}
          <div
            style={{
              width: isLandscape ? 1 : '82%',
              height: isLandscape ? 320 : 1,
              background:
                'linear-gradient(to bottom, transparent, rgba(255,255,255,0.16), transparent)',
              flexShrink: 0,
            }}
          />

          {/* SCANNABLE QR CODE SECTION (Zero warp, zero blur, zero 3D tilt) */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <QRCodeCard
              size={isLandscape ? 290 : 270}
              padding={22}
              scanProgress={qrScanProgress}
              cornerPulse={qrCornerPulse}
              elevationY={qrElevationY}
            />
          </div>
        </div>

        {/* Bottom URL & Scan CTA Pill Badge */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 16,
            padding: '13px 28px',
            borderRadius: 9999,
            background: 'rgba(23, 26, 35, 0.86)',
            backdropFilter: 'blur(16px)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            boxShadow: '0 14px 40px rgba(0, 0, 0, 0.45)',
          }}
        >
          <QrCode size={18} color={BRAND.colors.rose} />
          <span
            style={{
              fontFamily: BRAND.fonts.mono,
              fontSize: 18,
              fontWeight: 700,
              color: '#FFFFFF',
              letterSpacing: '0.02em',
            }}
          >
            {BRAND.url}
          </span>
          <span style={{ color: 'rgba(255,255,255,0.25)' }}>•</span>
          <span
            style={{
              fontFamily: BRAND.fonts.sans,
              fontSize: 17,
              fontWeight: 700,
              backgroundImage: BRAND.gradients.loopText,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            Scan to Explore
          </span>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

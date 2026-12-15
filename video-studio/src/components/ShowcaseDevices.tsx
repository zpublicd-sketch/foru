import React from 'react';
import {
  Camera,
  CheckCircle2,
  Coins,
  Compass,
  Hammer,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Speaker,
  Star,
} from 'lucide-react';
import { interpolate, spring } from 'remotion';
import { BRAND, SHOWCASE_ITEMS } from '../theme/brand';
import { LoopaBrandMark } from './LoopaBrandMark';

const CATEGORY_ICONS = [Camera, Hammer, Compass, Speaker];

interface ShowcaseDevicesProps {
  frame: number;
  fps: number;
}

export const ShowcaseDevices: React.FC<ShowcaseDevicesProps> = ({ frame, fps }) => {
  // Spring entrance for Desktop Browser and Mobile Frame
  const browserEnter = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 105, mass: 0.9 },
  });

  const phoneEnter = spring({
    frame: Math.max(0, frame - 14),
    fps,
    config: { damping: 15, stiffness: 110, mass: 0.85 },
  });

  // Subtle organic floating and gentle 3D tilt evolution
  const browserY = interpolate(browserEnter, [0, 1], [110, 0]) + Math.sin(frame * 0.03) * 5;
  const browserRotateY = interpolate(browserEnter, [0, 1], [-12, -5]) + Math.sin(frame * 0.02) * 1.4;
  const browserRotateX = interpolate(browserEnter, [0, 1], [8, 3.5]);

  const phoneY = interpolate(phoneEnter, [0, 1], [140, 0]) + Math.cos(frame * 0.035) * 6;
  const phoneRotateY = interpolate(phoneEnter, [0, 1], [16, 7]) + Math.cos(frame * 0.025) * 1.6;
  const phoneRotateX = interpolate(phoneEnter, [0, 1], [10, 4]);

  // Simulated Marketplace scroll inside browser viewport (frames 90..480)
  const scrollOffset = interpolate(frame, [95, 290, 430, 560], [0, -145, -145, -240], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Animated cursor gliding over browser cards
  const cursorX = interpolate(frame, [60, 160, 260, 380, 500], [180, 440, 690, 460, 740], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const cursorY = interpolate(frame, [60, 160, 260, 380, 500], [190, 340, 340, 470, 410], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const cursorOpacity = interpolate(frame, [45, 70, 640, 680], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const isClicking = (frame > 250 && frame < 276) || (frame > 490 && frame < 516);
  const activeCardIdx = frame < 260 ? 0 : frame < 440 ? 1 : 2;

  // Phone screen transitions between OTP Escrow Pass and 3D Metallic Card
  const phoneTabProgress = interpolate(frame, [280, 325], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Staggered glassmorphic callout pills
  const pills = [
    {
      label: 'Escrow & 4-Digit OTP Protected',
      icon: ShieldCheck,
      color: BRAND.colors.ecoLight,
      delay: 34,
      top: -12,
      left: -38,
    },
    {
      label: 'Save up to 80% vs. Buying',
      icon: Sparkles,
      color: BRAND.colors.rose,
      delay: 46,
      bottom: 18,
      left: -46,
    },
    {
      label: 'Earn 8 Pts = 1 MAD',
      icon: Coins,
      color: BRAND.colors.gold,
      delay: 58,
      top: 12,
      right: -24,
    },
  ];

  return (
    <div
      style={{
        position: 'relative',
        width: 1480,
        height: 700,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        perspective: 1800,
      }}
    >
      {/* DESKTOP BROWSER FRAME */}
      <div
        style={{
          position: 'relative',
          width: 1080,
          height: 620,
          borderRadius: 28,
          background: 'rgba(17, 20, 29, 0.92)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          boxShadow: '0 40px 100px rgba(0,0,0,0.65), 0 0 60px rgba(232,67,147,0.14)',
          overflow: 'hidden',
          opacity: browserEnter,
          transform: `translate3d(-90px, ${browserY}px, 0) rotateX(${browserRotateX}deg) rotateY(${browserRotateY}deg)`,
          transformStyle: 'preserve-3d',
        }}
      >
        {/* Browser Chrome Top Bar */}
        <div
          style={{
            height: 48,
            padding: '0 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            background: 'rgba(9, 11, 16, 0.9)',
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <span style={{ width: 11, height: 11, borderRadius: 9999, background: '#EF4444' }} />
            <span style={{ width: 11, height: 11, borderRadius: 9999, background: '#F59E0B' }} />
            <span style={{ width: 11, height: 11, borderRadius: 9999, background: '#10B981' }} />
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '5px 22px',
              borderRadius: 9999,
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.08)',
              fontFamily: BRAND.fonts.mono,
              fontSize: 12,
              color: BRAND.colors.slate300,
            }}
          >
            <Lock size={12} color={BRAND.colors.ecoLight} />
            <span>https://loopa.ma/marketplace</span>
          </div>
          <div style={{ width: 54 }} />
        </div>

        {/* Simulated LOOPA Web App Content */}
        <div style={{ padding: '22px 28px', position: 'relative', height: 572, overflow: 'hidden' }}>
          {/* Glass Navbar inside mockup */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 18px',
              borderRadius: 18,
              background: 'rgba(23, 26, 35, 0.85)',
              border: '1px solid rgba(255,255,255,0.1)',
              marginBottom: 20,
            }}
          >
            <LoopaBrandMark iconSize={28} fontSize={20} gap={10} />
            <div style={{ display: 'flex', gap: 22, fontFamily: BRAND.fonts.sans, fontSize: 13, fontWeight: 600, color: BRAND.colors.slate300 }}>
              <span style={{ color: '#FFFFFF' }}>Marketplace</span>
              <span>How It Works</span>
              <span>Packs</span>
              <span>Wallet</span>
            </div>
            <div
              style={{
                padding: '7px 16px',
                borderRadius: 9999,
                background: BRAND.gradients.loop,
                fontFamily: BRAND.fonts.sans,
                fontSize: 12,
                fontWeight: 700,
                color: '#FFFFFF',
              }}
            >
              List Idle Gear
            </div>
          </div>

          {/* Scrolling Content Area */}
          <div style={{ transform: `translateY(${scrollOffset}px)` }}>
            {/* Search Pill */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                borderRadius: 20,
                background: 'rgba(23, 26, 35, 0.9)',
                border: '1px solid rgba(232,67,147,0.3)',
                boxShadow: '0 10px 30px rgba(232,67,147,0.12)',
                marginBottom: 22,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Search size={18} color={BRAND.colors.rose} />
                <span style={{ fontFamily: BRAND.fonts.sans, fontSize: 15, color: '#FFFFFF', fontWeight: 600 }}>
                  Sony A7 III, Bosch 18V, Camping Gear...
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: BRAND.fonts.mono, fontSize: 12, color: BRAND.colors.slate300 }}>
                  <MapPin size={14} color={BRAND.colors.amber} /> Casablanca & Morocco
                </span>
                <span
                  style={{
                    padding: '8px 18px',
                    borderRadius: 9999,
                    background: BRAND.gradients.loop,
                    fontFamily: BRAND.fonts.sans,
                    fontSize: 13,
                    fontWeight: 700,
                    color: '#FFFFFF',
                  }}
                >
                  Loop It
                </span>
              </div>
            </div>

            {/* 2x2 Marketplace Gear Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
              {SHOWCASE_ITEMS.map((item, idx) => {
                const Icon = CATEGORY_ICONS[idx % CATEGORY_ICONS.length];
                const isHighlighted = idx === activeCardIdx;
                return (
                  <div
                    key={item.title}
                    style={{
                      borderRadius: 22,
                      padding: 18,
                      background: isHighlighted ? 'rgba(30, 34, 48, 0.96)' : 'rgba(23, 26, 35, 0.78)',
                      border: isHighlighted
                        ? '1.5px solid rgba(232, 67, 147, 0.75)'
                        : '1px solid rgba(255,255,255,0.1)',
                      boxShadow: isHighlighted ? '0 16px 38px rgba(232,67,147,0.22)' : 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 14,
                    }}
                  >
                    <div
                      style={{
                        height: 112,
                        borderRadius: 16,
                        background: `linear-gradient(135deg, ${item.accent}22 0%, rgba(9,11,16,0.9) 100%)`,
                        border: '1px solid rgba(255,255,255,0.08)',
                        position: 'relative',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size={44} color={item.accent} strokeWidth={1.7} />
                      <span
                        style={{
                          position: 'absolute',
                          top: 10,
                          left: 10,
                          padding: '4px 10px',
                          borderRadius: 9999,
                          background: 'rgba(9,11,16,0.85)',
                          border: '1px solid rgba(16,185,129,0.35)',
                          fontFamily: BRAND.fonts.mono,
                          fontSize: 10,
                          color: BRAND.colors.ecoLight,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <ShieldCheck size={11} /> Escrow
                      </span>
                      <span
                        style={{
                          position: 'absolute',
                          top: 10,
                          right: 10,
                          padding: '4px 10px',
                          borderRadius: 9999,
                          background: 'rgba(16,185,129,0.18)',
                          fontFamily: BRAND.fonts.mono,
                          fontSize: 10,
                          fontWeight: 700,
                          color: BRAND.colors.ecoLight,
                        }}
                      >
                        {item.retailSaving}
                      </span>
                      <span
                        style={{
                          position: 'absolute',
                          bottom: 10,
                          right: 10,
                          padding: '3px 8px',
                          borderRadius: 9999,
                          background: 'rgba(9,11,16,0.85)',
                          fontFamily: BRAND.fonts.mono,
                          fontSize: 10,
                          color: '#FFFFFF',
                        }}
                      >
                        {item.quality}/100
                      </span>
                    </div>

                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: BRAND.fonts.mono, fontSize: 11, color: BRAND.colors.slate400 }}>
                        <span>{item.city}</span>
                        <span style={{ color: BRAND.colors.gold, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Star size={11} fill={BRAND.colors.gold} color={BRAND.colors.gold} /> {item.rating}
                        </span>
                      </div>
                      <div style={{ marginTop: 4, fontFamily: BRAND.fonts.display, fontSize: 17, fontWeight: 700, color: '#FFFFFF' }}>
                        {item.title}
                      </div>
                      <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div>
                          <span style={{ fontFamily: BRAND.fonts.mono, fontSize: 20, fontWeight: 700, color: '#FFFFFF' }}>
                            {item.price} MAD
                          </span>
                          <span style={{ fontFamily: BRAND.fonts.sans, fontSize: 12, color: BRAND.colors.slate400 }}>/day</span>
                        </div>
                        <span
                          style={{
                            padding: '4px 10px',
                            borderRadius: 9999,
                            background: 'rgba(245,158,11,0.16)',
                            fontFamily: BRAND.fonts.mono,
                            fontSize: 11,
                            fontWeight: 700,
                            color: BRAND.colors.gold,
                          }}
                        >
                          +{item.points} PTS
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Animated Cursor Overlay */}
          <div
            style={{
              position: 'absolute',
              left: cursorX,
              top: cursorY,
              opacity: cursorOpacity,
              pointerEvents: 'none',
              transform: `scale(${isClicking ? 0.86 : 1})`,
              zIndex: 30,
            }}
          >
            {isClicking && (
              <div
                style={{
                  position: 'absolute',
                  top: -14,
                  left: -14,
                  width: 36,
                  height: 36,
                  borderRadius: 9999,
                  border: `2px solid ${BRAND.colors.rose}`,
                  opacity: 0.7,
                }}
              />
            )}
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 3L19.5 11.2L12.5 13.5L9.8 20.5L4 3Z"
                fill="#FFFFFF"
                stroke="#090B10"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* FLOATING 3D MOBILE DEVICE FRAME (OTP Handover & 3D Metallic Card) */}
      <div
        style={{
          position: 'absolute',
          right: 40,
          bottom: 24,
          width: 332,
          height: 585,
          borderRadius: 42,
          padding: 12,
          background: 'linear-gradient(145deg, #252A38 0%, #0D1017 100%)',
          border: '1.5px solid rgba(255,255,255,0.2)',
          boxShadow: '0 36px 80px rgba(0,0,0,0.72), 0 0 46px rgba(16,185,129,0.18)',
          opacity: phoneEnter,
          transform: `translate3d(0, ${phoneY}px, 80px) rotateX(${phoneRotateX}deg) rotateY(${phoneRotateY}deg)`,
          transformStyle: 'preserve-3d',
        }}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            borderRadius: 32,
            background: '#090B10',
            padding: '18px 18px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          {/* Phone Notch */}
          <div style={{ width: 96, height: 20, borderRadius: 9999, background: '#171A23', margin: '0 auto 10px' }} />

          {/* Screen 1: OTP Handover & Escrow */}
          <div
            style={{
              opacity: 1 - phoneTabProgress,
              transform: `translateY(${-phoneTabProgress * 24}px)`,
              position: phoneTabProgress > 0.9 ? 'absolute' : 'relative',
              inset: phoneTabProgress > 0.9 ? '48px 18px 20px' : undefined,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontFamily: BRAND.fonts.mono, fontSize: 11, color: BRAND.colors.ecoLight, textTransform: 'uppercase', letterSpacing: '0.12em' }}>
                Live Handover
              </span>
              <span style={{ padding: '4px 10px', borderRadius: 9999, background: 'rgba(16,185,129,0.15)', fontFamily: BRAND.fonts.mono, fontSize: 10, color: BRAND.colors.ecoLight }}>
                ESCROW LOCKED
              </span>
            </div>

            <div style={{ fontFamily: BRAND.fonts.display, fontSize: 21, fontWeight: 800, color: '#FFFFFF', lineHeight: 1.15 }}>
              4-Digit OTP Handover
            </div>

            {/* OTP Digits Box */}
            <div
              style={{
                padding: '16px 12px',
                borderRadius: 20,
                background: 'rgba(23,26,35,0.9)',
                border: '1px solid rgba(255,255,255,0.12)',
                display: 'flex',
                justifyContent: 'center',
                gap: 10,
              }}
            >
              {['4', '8', '2', '9'].map((digit) => (
                <div
                  key={digit}
                  style={{
                    width: 48,
                    height: 58,
                    borderRadius: 14,
                    background: 'rgba(9,11,16,0.95)',
                    border: '1.5px solid rgba(232,67,147,0.55)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: BRAND.fonts.mono,
                    fontSize: 26,
                    fontWeight: 700,
                    color: '#FFFFFF',
                  }}
                >
                  {digit}
                </div>
              ))}
            </div>

            <div
              style={{
                padding: 14,
                borderRadius: 18,
                background: 'rgba(16,185,129,0.1)',
                border: '1px solid rgba(16,185,129,0.28)',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <CheckCircle2 size={20} color={BRAND.colors.ecoLight} />
              <div>
                <div style={{ fontFamily: BRAND.fonts.sans, fontSize: 13, fontWeight: 700, color: '#FFFFFF' }}>
                  Before-Rental Photos Verified
                </div>
                <div style={{ fontFamily: BRAND.fonts.mono, fontSize: 11, color: BRAND.colors.ecoLight }}>
                  CIN KYC • Deposit Protected
                </div>
              </div>
            </div>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: 16,
                background: BRAND.gradients.loop,
                textAlign: 'center',
                fontFamily: BRAND.fonts.sans,
                fontSize: 14,
                fontWeight: 700,
                color: '#FFFFFF',
              }}
            >
              Confirm Handover & Start Loop
            </div>
          </div>

          {/* Screen 2: LOOPA 3D Metallic Card */}
          <div
            style={{
              opacity: phoneTabProgress,
              transform: `translateY(${(1 - phoneTabProgress) * 28}px)`,
              position: 'absolute',
              inset: '48px 18px 20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              pointerEvents: 'none',
            }}
          >
            <div>
              <span style={{ fontFamily: BRAND.fonts.mono, fontSize: 11, color: BRAND.colors.gold, textTransform: 'uppercase', letterSpacing: '0.12em' }}>
                Wallet & Rewards
              </span>
              <div style={{ marginTop: 4, fontFamily: BRAND.fonts.display, fontSize: 21, fontWeight: 800, color: '#FFFFFF' }}>
                LOOPA Metal Card
              </div>
            </div>

            <div
              style={{
                borderRadius: 22,
                padding: 18,
                background: BRAND.gradients.card,
                border: '1px solid rgba(255,255,255,0.2)',
                boxShadow: '0 20px 44px rgba(0,0,0,0.6)',
                display: 'flex',
                flexDirection: 'column',
                gap: 20,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <LoopaBrandMark iconSize={24} fontSize={16} gap={8} />
                <span style={{ fontFamily: BRAND.fonts.mono, fontSize: 10, color: BRAND.colors.gold }}>PLUS METAL</span>
              </div>
              <div>
                <div style={{ fontFamily: BRAND.fonts.mono, fontSize: 10, color: BRAND.colors.slate400, textTransform: 'uppercase' }}>
                  LOOPA Points Balance
                </div>
                <div style={{ marginTop: 2, fontFamily: BRAND.fonts.mono, fontSize: 28, fontWeight: 700, color: BRAND.colors.gold }}>
                  1,240 PTS
                </div>
                <div style={{ fontFamily: BRAND.fonts.mono, fontSize: 12, color: BRAND.colors.ecoLight }}>
                  ≈ 155 MAD Wallet Credit
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: BRAND.fonts.mono, fontSize: 11, color: BRAND.colors.slate300 }}>
                <span>Casablanca</span>
                <span>8 PTS = 1 MAD</span>
              </div>
            </div>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: 16,
                background: 'rgba(245,158,11,0.14)',
                border: '1px solid rgba(245,158,11,0.3)',
                fontFamily: BRAND.fonts.mono,
                fontSize: 12,
                fontWeight: 600,
                color: BRAND.colors.gold,
                textAlign: 'center',
              }}
            >
              Redeemable Instantly on Rentals
            </div>
          </div>

          {/* Bottom Home Indicator */}
          <div style={{ width: 110, height: 4, borderRadius: 9999, background: 'rgba(255,255,255,0.22)', margin: '0 auto' }} />
        </div>
      </div>

      {/* STAGGERED GLASSMORPHIC CALLOUT PILLS */}
      {pills.map((pill) => {
        const PillIcon = pill.icon;
        const pSpring = spring({
          frame: Math.max(0, frame - pill.delay),
          fps,
          config: { damping: 14, stiffness: 130, mass: 0.7 },
        });
        return (
          <div
            key={pill.label}
            style={{
              position: 'absolute',
              top: pill.top,
              bottom: pill.bottom,
              left: pill.left,
              right: pill.right,
              opacity: pSpring,
              transform: `translateY(${interpolate(pSpring, [0, 1], [22, 0])}px) scale(${interpolate(pSpring, [0, 1], [0.9, 1])})`,
              padding: '12px 20px',
              borderRadius: 9999,
              background: 'rgba(23, 26, 35, 0.88)',
              backdropFilter: 'blur(16px)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              boxShadow: '0 16px 40px rgba(0,0,0,0.45)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              zIndex: 40,
            }}
          >
            <PillIcon size={18} color={pill.color} />
            <span style={{ fontFamily: BRAND.fonts.sans, fontSize: 15, fontWeight: 700, color: '#FFFFFF', whiteSpace: 'nowrap' }}>
              {pill.label}
            </span>
          </div>
        );
      })}
    </div>
  );
};

import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
// Optional Audio Hook: uncomment after placing MP3 files in /video-studio/public/audio/
// import { Audio } from 'remotion';
import { ArrowRight, Coins, MapPin, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { BRAND } from '../theme/brand';
import { LoopaBrandMark } from '../components/LoopaBrandMark';
import { AmbientBackdrop } from '../components/ZelligeBackdrop';
import { ShowcaseDevices } from '../components/ShowcaseDevices';
import { QRCodeCard } from '../components/QRCodeCard';

/**
 * Scene 1 (0:00 – 0:04 | 0..240f): Kinetic Hook
 */
const Scene1Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoSpring = spring({
    frame: Math.max(0, frame - 6),
    fps,
    config: { damping: 14, stiffness: 115, mass: 0.9 },
  });
  const badgeSpring = spring({
    frame: Math.max(0, frame - 24),
    fps,
    config: { damping: 16, stiffness: 120 },
  });
  const headlineSpring = spring({
    frame: Math.max(0, frame - 38),
    fps,
    config: { damping: 15, stiffness: 110 },
  });
  const taglineSpring = spring({
    frame: Math.max(0, frame - 56),
    fps,
    config: { damping: 16, stiffness: 120 },
  });

  // Exit transition at end of Scene 1
  const exitProgress = interpolate(frame, [212, 238], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });

  const shimmer = interpolate(frame, [25, 130], [-0.3, 1.35], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const iconSpin = interpolate(logoSpring, [0, 1], [-140, 0]);
  const logoScale = interpolate(logoSpring, [0, 1], [0.76, 1]) * interpolate(exitProgress, [0, 1], [1, 0.94]);
  const sceneOpacity = 1 - exitProgress;

  return (
    <AbsoluteFill
      style={{
        padding: '90px 160px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: sceneOpacity,
        transform: `translateY(${interpolate(exitProgress, [0, 1], [0, -32])}px)`,
      }}
    >
      {/* Animated Brand Logo Reveal (LTR Locked) */}
      <div
        style={{
          opacity: logoSpring,
          transform: `scale(${logoScale})`,
          marginBottom: 34,
        }}
      >
        <LoopaBrandMark
          iconSize={92}
          fontSize={74}
          gap={24}
          iconRotationDeg={iconSpin}
          shimmerProgress={shimmer}
          ringPulse={Math.sin(frame * 0.08) * 0.5 + 0.5}
        />
      </div>

      {/* Location Glass Pill */}
      <div
        style={{
          opacity: badgeSpring,
          transform: `translateY(${interpolate(badgeSpring, [0, 1], [18, 0])}px)`,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 10,
          padding: '10px 22px',
          borderRadius: 9999,
          background: 'rgba(23, 26, 35, 0.8)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          marginBottom: 28,
        }}
      >
        <MapPin size={16} color={BRAND.colors.amber} />
        <span
          style={{
            fontFamily: BRAND.fonts.mono,
            fontSize: 15,
            fontWeight: 600,
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
            color: BRAND.colors.slate200,
          }}
        >
          {BRAND.location}
        </span>
      </div>

      {/* Bold Kinetic Headline */}
      <div
        style={{
          opacity: headlineSpring,
          transform: `translateY(${interpolate(headlineSpring, [0, 1], [28, 0])}px) scale(${interpolate(headlineSpring, [0, 1], [0.96, 1])})`,
          textAlign: 'center',
          fontFamily: BRAND.fonts.display,
          fontWeight: 800,
          fontSize: 94,
          letterSpacing: '-0.04em',
          lineHeight: 1.0,
          color: '#FFFFFF',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <span>{BRAND.headlineLead}</span>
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

      {/* Tagline */}
      <p
        style={{
          marginTop: 26,
          opacity: taglineSpring,
          transform: `translateY(${interpolate(taglineSpring, [0, 1], [18, 0])}px)`,
          fontFamily: BRAND.fonts.sans,
          fontSize: 30,
          fontWeight: 500,
          color: BRAND.colors.slate300,
          textAlign: 'center',
          maxWidth: 960,
        }}
      >
        {BRAND.tagline}{' '}
        <span style={{ color: BRAND.colors.ecoLight, fontWeight: 700 }}>Save up to 80%.</span>
      </p>
    </AbsoluteFill>
  );
};

/**
 * Scene 2 (0:04 – 0:09 | 240..540f): The Problem & Promise
 */
const Scene2ProblemPromise: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Phase 1: Problem (0..145f)
  const problemWords = ['Expensive', 'pro', 'gear,', 'bought', 'once,', 'gathering', 'dust.'];
  const problemExit = interpolate(frame, [120, 146], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });

  // Phase 2: Promise (140..300f)
  const promiseWords = ['Rent', 'it', 'nearby.', 'Save', 'up', 'to', '80%.'];
  const subPromiseSpring = spring({
    frame: Math.max(0, frame - 188),
    fps,
    config: { damping: 15, stiffness: 120 },
  });

  const sceneExit = interpolate(frame, [274, 298], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });

  const showProblem = frame < 150;
  const showPromise = frame >= 134;

  return (
    <AbsoluteFill
      style={{
        padding: '90px 160px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: 1 - sceneExit,
      }}
    >
      {showProblem && (
        <div
          style={{
            position: 'absolute',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            opacity: 1 - problemExit,
            transform: `translateY(${interpolate(problemExit, [0, 1], [0, -40])}px) scale(${interpolate(problemExit, [0, 1], [1, 0.94])})`,
          }}
        >
          <span
            style={{
              padding: '8px 20px',
              borderRadius: 9999,
              background: 'rgba(249, 115, 22, 0.14)',
              border: '1px solid rgba(249, 115, 22, 0.3)',
              fontFamily: BRAND.fonts.mono,
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: BRAND.colors.amber,
              marginBottom: 28,
            }}
          >
            Why Pay Full Retail?
          </span>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: '12px 22px',
              maxWidth: 1180,
            }}
          >
            {problemWords.map((word, idx) => {
              const wordSpring = spring({
                frame: Math.max(0, frame - idx * 6),
                fps,
                config: { damping: 14, stiffness: 150 },
              });
              const isMuted = idx >= 5;
              return (
                <span
                  key={`${word}-${idx}`}
                  style={{
                    fontFamily: BRAND.fonts.display,
                    fontWeight: 800,
                    fontSize: 78,
                    letterSpacing: '-0.03em',
                    lineHeight: 1.08,
                    color: isMuted ? BRAND.colors.slate400 : '#FFFFFF',
                    opacity: wordSpring,
                    transform: `translateY(${interpolate(wordSpring, [0, 1], [34, 0])}px)`,
                  }}
                >
                  {word}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {showPromise && (
        <div
          style={{
            position: 'absolute',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          <span
            style={{
              padding: '8px 20px',
              borderRadius: 9999,
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              fontFamily: BRAND.fonts.mono,
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: BRAND.colors.ecoLight,
              marginBottom: 28,
              opacity: spring({ frame: Math.max(0, frame - 138), fps, config: { damping: 16 } }),
            }}
          >
            The Smart Circular Loop
          </span>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: '12px 22px',
              maxWidth: 1220,
            }}
          >
            {promiseWords.map((word, idx) => {
              const wordSpring = spring({
                frame: Math.max(0, frame - 142 - idx * 5),
                fps,
                config: { damping: 14, stiffness: 155 },
              });
              const isAccent = word === '80%.' || word === 'Save';
              return (
                <span
                  key={`${word}-${idx}`}
                  style={{
                    fontFamily: BRAND.fonts.display,
                    fontWeight: 800,
                    fontSize: 86,
                    letterSpacing: '-0.035em',
                    lineHeight: 1.05,
                    color: isAccent ? undefined : '#FFFFFF',
                    backgroundImage: isAccent ? BRAND.gradients.loopText : undefined,
                    WebkitBackgroundClip: isAccent ? 'text' : undefined,
                    WebkitTextFillColor: isAccent ? 'transparent' : undefined,
                    backgroundClip: isAccent ? 'text' : undefined,
                    opacity: wordSpring,
                    transform: `translateY(${interpolate(wordSpring, [0, 1], [38, 0])}px) scale(${interpolate(wordSpring, [0, 1], [0.92, 1])})`,
                  }}
                >
                  {word}
                </span>
              );
            })}
          </div>

          <p
            style={{
              marginTop: 28,
              opacity: subPromiseSpring,
              transform: `translateY(${interpolate(subPromiseSpring, [0, 1], [18, 0])}px)`,
              fontFamily: BRAND.fonts.sans,
              fontSize: 28,
              fontWeight: 500,
              color: BRAND.colors.slate300,
              textAlign: 'center',
            }}
          >
            Or list your idle items and keep <span style={{ color: '#FFFFFF', fontWeight: 700 }}>85% in MAD</span> — fully protected.
          </p>
        </div>
      )}
    </AbsoluteFill>
  );
};

/**
 * Scene 3 (0:09 – 0:21 | 540..1260f): Interactive UI Showcase
 */
const Scene3Showcase: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const headerSpring = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 16, stiffness: 120 },
  });

  const sceneExit = interpolate(frame, [692, 718], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });

  return (
    <AbsoluteFill
      style={{
        padding: '72px 154px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        opacity: 1 - sceneExit,
        transform: `scale(${interpolate(sceneExit, [0, 1], [1, 0.96])})`,
      }}
    >
      {/* Top Section Header */}
      <div
        style={{
          opacity: headerSpring,
          transform: `translateY(${interpolate(headerSpring, [0, 1], [-18, 0])}px)`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
        }}
      >
        <span
          style={{
            fontFamily: BRAND.fonts.mono,
            fontSize: 14,
            fontWeight: 700,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: BRAND.colors.rose,
          }}
        >
          Cameras • Power Tools • Camping • Event Audio
        </span>
        <h2
          style={{
            marginTop: 8,
            marginBottom: 0,
            fontFamily: BRAND.fonts.display,
            fontSize: 48,
            fontWeight: 800,
            letterSpacing: '-0.03em',
            color: '#FFFFFF',
          }}
        >
          Discover, Book &amp; Handover in Seconds
        </h2>
      </div>

      {/* 3D Browser & Mobile Showcase */}
      <div style={{ transform: 'scale(0.95)', transformOrigin: 'center center' }}>
        <ShowcaseDevices frame={frame} fps={fps} />
      </div>
    </AbsoluteFill>
  );
};

/**
 * Scene 4 (0:21 – 0:26 | 1260..1560f): Trust & Highlights (3 Rapid-Fire Cards)
 */
const Scene4TrustHighlights: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const titleSpring = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 15, stiffness: 125 },
  });

  const sceneExit = interpolate(frame, [274, 298], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });

  const cards = [
    {
      icon: ShieldCheck,
      badge: '100% Escrow',
      title: 'Escrow & 4-Digit OTP',
      desc: 'Deposits stay locked in MAD escrow and unlock only on verified OTP return.',
      accent: BRAND.colors.ecoLight,
      delay: 18,
    },
    {
      icon: UserCheck,
      badge: 'CIN KYC Verified',
      title: 'Trusted Local Owners',
      desc: 'Rent from verified peers & partner shops with Before/After photo logs.',
      accent: BRAND.colors.rose,
      delay: 30,
    },
    {
      icon: Coins,
      badge: '8 PTS = 1 MAD',
      title: 'Earn LOOPA Points',
      desc: 'Every completed loop credits points to your 3D Metallic Card & tracks CO₂ saved.',
      accent: BRAND.colors.gold,
      delay: 42,
    },
  ];

  return (
    <AbsoluteFill
      style={{
        padding: '90px 154px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 54,
        opacity: 1 - sceneExit,
        transform: `translateY(${interpolate(sceneExit, [0, 1], [0, -24])}px)`,
      }}
    >
      <div
        style={{
          opacity: titleSpring,
          transform: `translateY(${interpolate(titleSpring, [0, 1], [24, 0])}px)`,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: BRAND.fonts.mono,
            fontSize: 15,
            fontWeight: 700,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: BRAND.colors.amber,
            marginBottom: 12,
          }}
        >
          LOOPA Trust &amp; Ecosystem
        </div>
        <h2
          style={{
            margin: 0,
            fontFamily: BRAND.fonts.display,
            fontSize: 64,
            fontWeight: 800,
            letterSpacing: '-0.03em',
            color: '#FFFFFF',
          }}
        >
          Engineered like fintech.{' '}
          <span
            style={{
              backgroundImage: BRAND.gradients.loopText,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            Built for Morocco.
          </span>
        </h2>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 32,
          width: '100%',
        }}
      >
        {cards.map((card) => {
          const Icon = card.icon;
          const cardSpring = spring({
            frame: Math.max(0, frame - card.delay),
            fps,
            config: { damping: 14, stiffness: 135, mass: 0.85 },
          });
          return (
            <div
              key={card.title}
              style={{
                opacity: cardSpring,
                transform: `translateY(${interpolate(cardSpring, [0, 1], [60, 0])}px) scale(${interpolate(cardSpring, [0, 1], [0.92, 1])})`,
                borderRadius: 28,
                padding: '38px 34px',
                background: 'rgba(23, 26, 35, 0.82)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: 350,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
                  <div
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: 20,
                      background: `${card.accent}1A`,
                      border: `1px solid ${card.accent}44`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={32} color={card.accent} />
                  </div>
                  <span
                    style={{
                      padding: '6px 14px',
                      borderRadius: 9999,
                      background: `${card.accent}18`,
                      border: `1px solid ${card.accent}40`,
                      fontFamily: BRAND.fonts.mono,
                      fontSize: 13,
                      fontWeight: 700,
                      color: card.accent,
                    }}
                  >
                    {card.badge}
                  </span>
                </div>

                <h3
                  style={{
                    margin: 0,
                    fontFamily: BRAND.fonts.display,
                    fontSize: 30,
                    fontWeight: 800,
                    color: '#FFFFFF',
                    lineHeight: 1.15,
                  }}
                >
                  {card.title}
                </h3>

                <p
                  style={{
                    marginTop: 14,
                    marginBottom: 0,
                    fontFamily: BRAND.fonts.sans,
                    fontSize: 19,
                    lineHeight: 1.5,
                    color: BRAND.colors.slate300,
                  }}
                >
                  {card.desc}
                </p>
              </div>

              <div
                style={{
                  marginTop: 28,
                  height: 4,
                  width: `${Math.round(cardSpring * 100)}%`,
                  borderRadius: 9999,
                  background: `linear-gradient(90deg, ${card.accent}, transparent)`,
                }}
              />
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/**
 * Scene 5 (0:26 – 0:30 | 1560..1800f): Strong Outro & CTA
 */
const Scene5OutroCTA: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoSpring = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 14, stiffness: 120 },
  });
  const ctaSpring = spring({
    frame: Math.max(0, frame - 18),
    fps,
    config: { damping: 15, stiffness: 125 },
  });
  const qrSpring = spring({
    frame: Math.max(0, frame - 26),
    fps,
    config: { damping: 16, stiffness: 115 },
  });

  const shimmer = interpolate(frame, [16, 120], [-0.25, 1.35], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const scanProgress = (Math.sin(frame * 0.08) + 1) * 0.5;

  return (
    <AbsoluteFill
      style={{
        padding: '90px 160px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 80,
      }}
    >
      {/* Left Column: Brand Logo, Headline, URL Pill & CTA */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        <div
          style={{
            opacity: logoSpring,
            transform: `translateY(${interpolate(logoSpring, [0, 1], [24, 0])}px)`,
            marginBottom: 28,
          }}
        >
          <LoopaBrandMark
            iconSize={76}
            fontSize={62}
            gap={20}
            shimmerProgress={shimmer}
            ringPulse={0.6}
          />
        </div>

        <h2
          style={{
            margin: 0,
            opacity: ctaSpring,
            transform: `translateY(${interpolate(ctaSpring, [0, 1], [26, 0])}px)`,
            fontFamily: BRAND.fonts.display,
            fontSize: 64,
            fontWeight: 800,
            letterSpacing: '-0.035em',
            lineHeight: 1.04,
            color: '#FFFFFF',
          }}
        >
          Start Your First Loop{' '}
          <span
            style={{
              backgroundImage: BRAND.gradients.loopText,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            Today.
          </span>
        </h2>

        <p
          style={{
            marginTop: 18,
            marginBottom: 34,
            opacity: ctaSpring,
            fontFamily: BRAND.fonts.sans,
            fontSize: 24,
            color: BRAND.colors.slate300,
          }}
        >
          {BRAND.motto} • {BRAND.location}
        </p>

        {/* Bold Website URL Pill + CTA Button */}
        <div
          style={{
            opacity: ctaSpring,
            transform: `translateY(${interpolate(ctaSpring, [0, 1], [20, 0])}px)`,
            display: 'flex',
            alignItems: 'center',
            gap: 18,
          }}
        >
          <div
            style={{
              padding: '18px 34px',
              borderRadius: 9999,
              background: BRAND.gradients.loop,
              boxShadow: '0 14px 40px rgba(232, 67, 147, 0.45)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 12,
              fontFamily: BRAND.fonts.display,
              fontSize: 24,
              fontWeight: 800,
              color: '#FFFFFF',
            }}
          >
            <Sparkles size={22} color="#FFFFFF" />
            <span>Visit {BRAND.displayUrl}</span>
            <ArrowRight size={22} color="#FFFFFF" />
          </div>

          <div
            style={{
              padding: '18px 26px',
              borderRadius: 9999,
              background: 'rgba(23, 26, 35, 0.85)',
              border: '1px solid rgba(255,255,255,0.14)',
              fontFamily: BRAND.fonts.mono,
              fontSize: 18,
              fontWeight: 600,
              color: BRAND.colors.slate200,
            }}
          >
            {BRAND.url}
          </div>
        </div>
      </div>

      {/* Right Column: Clean High-Contrast QR Card */}
      <div
        style={{
          opacity: qrSpring,
          transform: `scale(${interpolate(qrSpring, [0, 1], [0.88, 1])})`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        <QRCodeCard
          size={310}
          padding={24}
          scanProgress={scanProgress}
          cornerPulse={0.7}
          label="Scan to Try LOOPA"
        />
      </div>
    </AbsoluteFill>
  );
};

export const WebsiteIntro: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  // Gentle ambient phase over 30s
  const ambientPhase = (frame / durationInFrames) * Math.PI * 4;

  // Avoid unused import warning for staticFile when audio is commented out
  void staticFile;

  return (
    <AbsoluteFill style={{ backgroundColor: BRAND.colors.obsidian }}>
      {/* Optional Background Music & SFX Hooks:
          1. Place bg-music.mp3 (and optional whoosh.mp3) in /video-studio/public/audio/
          2. Uncomment the Audio import above and the <Audio /> components below
      <Audio src={staticFile('audio/bg-music.mp3')} volume={0.45} />
      <Sequence from={232} durationInFrames={45}>
        <Audio src={staticFile('audio/whoosh.mp3')} volume={0.6} />
      </Sequence>
      <Sequence from={532} durationInFrames={45}>
        <Audio src={staticFile('audio/whoosh.mp3')} volume={0.6} />
      </Sequence>
      */}

      <AmbientBackdrop phase={ambientPhase} />

      <Sequence from={0} durationInFrames={240}>
        <Scene1Hook />
      </Sequence>

      <Sequence from={240} durationInFrames={300}>
        <Scene2ProblemPromise />
      </Sequence>

      <Sequence from={540} durationInFrames={720}>
        <Scene3Showcase />
      </Sequence>

      <Sequence from={1260} durationInFrames={300}>
        <Scene4TrustHighlights />
      </Sequence>

      <Sequence from={1560} durationInFrames={240}>
        <Scene5OutroCTA />
      </Sequence>
    </AbsoluteFill>
  );
};

import React, { useEffect } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';

const FLOATING_NODES = [
  { id: 'n1', left: '10%', top: '22%', size: 12, color: 'bg-[#E84393]/45 dark:bg-[#E84393]/35', duration: 14, dx: 24, dy: -36 },
  { id: 'n2', left: '24%', top: '68%', size: 14, color: 'bg-[#F97316]/40 dark:bg-[#F97316]/30', duration: 18, dx: -20, dy: -44 },
  { id: 'n3', left: '48%', top: '16%', size: 10, color: 'bg-emerald-500/40 dark:bg-emerald-400/35', duration: 16, dx: 18, dy: 30 },
  { id: 'n4', left: '72%', top: '34%', size: 12, color: 'bg-[#E84393]/40 dark:bg-[#E84393]/30', duration: 20, dx: -28, dy: -32 },
  { id: 'n5', left: '84%', top: '74%', size: 11, color: 'bg-emerald-500/40 dark:bg-emerald-400/30', duration: 17, dx: -22, dy: -40 },
  { id: 'n6', left: '60%', top: '82%', size: 10, color: 'bg-[#F97316]/45 dark:bg-[#F97316]/35', duration: 15, dx: 26, dy: -28 },
];

export function BackgroundFlow() {
  const prefersReduced = useReducedMotion();
  const mouseX = useMotionValue(-9999);
  const mouseY = useMotionValue(-9999);
  const smoothX = useSpring(mouseX, { stiffness: 70, damping: 24, mass: 0.6 });
  const smoothY = useSpring(mouseY, { stiffness: 70, damping: 24, mass: 0.6 });

  useEffect(() => {
    if (prefersReduced) return undefined;
    const handlePointerMove = (e) => {
      mouseX.set(e.clientX - 240);
      mouseY.set(e.clientY - 240);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, [mouseX, mouseY, prefersReduced]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
    >
      {/* Subtle Cursor-Following Ambient Aura (radial gradient, zero live filter blur) */}
      {!prefersReduced && (
        <motion.div
          style={{
            x: smoothX,
            y: smoothY,
            background:
              'radial-gradient(circle, rgba(232, 67, 147, 0.18) 0%, rgba(249, 115, 22, 0.1) 40%, transparent 70%)',
          }}
          className="hidden md:block absolute top-0 left-0 w-[480px] h-[480px] rounded-full opacity-95 dark:opacity-100 will-change-transform"
        />
      )}

      {/* Drifting Aurora Gradient Orbs (radial gradients without live GPU blur repaints) */}
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { x: [0, 48, -24, 0], y: [0, 32, 56, 0], scale: [1, 1.08, 0.96, 1] }
        }
        transition={{ repeat: Infinity, duration: 22, ease: 'easeInOut' }}
        style={{
          background:
            'radial-gradient(circle, rgba(232, 67, 147, 0.21) 0%, rgba(232, 67, 147, 0.08) 44%, transparent 72%)',
        }}
        className="absolute -top-32 -left-24 w-[480px] h-[480px] sm:w-[660px] sm:h-[660px] rounded-full will-change-transform"
      />

      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { x: [0, -56, 20, 0], y: [0, 44, -28, 0], scale: [1, 0.94, 1.07, 1] }
        }
        transition={{ repeat: Infinity, duration: 26, ease: 'easeInOut' }}
        style={{
          background:
            'radial-gradient(circle, rgba(249, 115, 22, 0.18) 0%, rgba(249, 115, 22, 0.07) 45%, transparent 72%)',
        }}
        className="absolute top-[24%] -right-32 w-[500px] h-[500px] sm:w-[680px] sm:h-[680px] rounded-full will-change-transform"
      />

      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { x: [0, 40, -30, 0], y: [0, -40, 20, 0], scale: [1, 1.1, 0.95, 1] }
        }
        transition={{ repeat: Infinity, duration: 24, ease: 'easeInOut' }}
        style={{
          background:
            'radial-gradient(circle, rgba(16, 185, 129, 0.16) 0%, rgba(16, 185, 129, 0.05) 45%, transparent 72%)',
        }}
        className="absolute -bottom-36 left-[12%] w-[520px] h-[520px] sm:w-[700px] sm:h-[700px] rounded-full will-change-transform"
      />

      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { x: [0, -34, 28, 0], y: [0, -24, 34, 0] }
        }
        transition={{ repeat: Infinity, duration: 20, ease: 'easeInOut' }}
        style={{
          background:
            'radial-gradient(circle, rgba(56, 189, 248, 0.11) 0%, transparent 68%)',
        }}
        className="hidden sm:block absolute bottom-[18%] right-[18%] w-[380px] h-[380px] rounded-full will-change-transform"
      />

      {/* Flowing SVG Ribbons & Animated Circular Energy Streams */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full opacity-50 dark:opacity-35"
        fill="none"
      >
        <defs>
          <linearGradient id="bgFlowRibbonA" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E84393" stopOpacity="0" />
            <stop offset="30%" stopColor="#E84393" stopOpacity="0.28" />
            <stop offset="65%" stopColor="#F97316" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="bgFlowRibbonB" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0" />
            <stop offset="35%" stopColor="#10B981" stopOpacity="0.24" />
            <stop offset="70%" stopColor="#E84393" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="bgFlowPulse" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E84393" stopOpacity="0.65" />
            <stop offset="50%" stopColor="#F97316" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.65" />
          </linearGradient>
        </defs>

        {/* Base sweeping ribbons */}
        <path
          d="M-120,210 C220,70 480,390 820,230 C1120,90 1320,260 1560,140"
          stroke="url(#bgFlowRibbonA)"
          strokeWidth="3.2"
        />
        <path
          d="M-140,560 C180,700 520,420 860,590 C1160,740 1340,520 1580,650"
          stroke="url(#bgFlowRibbonB)"
          strokeWidth="3.2"
        />
        <path
          d="M-80,790 C280,620 620,860 980,680 C1240,550 1400,720 1560,600"
          stroke="url(#bgFlowRibbonA)"
          strokeWidth="2.4"
        />

        {/* Animated flowing light streams along the curves */}
        {!prefersReduced && (
          <>
            <motion.path
              d="M-120,210 C220,70 480,390 820,230 C1120,90 1320,260 1560,140"
              stroke="url(#bgFlowPulse)"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray="160 1380"
              animate={{ strokeDashoffset: [0, -1540] }}
              transition={{ repeat: Infinity, duration: 15, ease: 'linear' }}
            />
            <motion.path
              d="M-140,560 C180,700 520,420 860,590 C1160,740 1340,520 1580,650"
              stroke="url(#bgFlowPulse)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray="130 1430"
              animate={{ strokeDashoffset: [-1560, 0] }}
              transition={{ repeat: Infinity, duration: 19, ease: 'linear' }}
            />
          </>
        )}

        {/* Subtle background orbital loop rings */}
        <motion.circle
          cx="1260"
          cy="180"
          r="210"
          stroke="#E84393"
          strokeOpacity="0.18"
          strokeWidth="2.5"
          strokeDasharray="10 14"
          animate={prefersReduced ? undefined : { rotate: 360 }}
          transition={{ repeat: Infinity, duration: 60, ease: 'linear' }}
          style={{ transformOrigin: '1260px 180px' }}
        />
        <motion.circle
          cx="160"
          cy="720"
          r="240"
          stroke="#10B981"
          strokeOpacity="0.18"
          strokeWidth="2.5"
          strokeDasharray="8 16"
          animate={prefersReduced ? undefined : { rotate: -360 }}
          transition={{ repeat: Infinity, duration: 72, ease: 'linear' }}
          style={{ transformOrigin: '160px 720px' }}
        />
      </svg>

      {/* Soft Bokeh Floating Nodes */}
      {!prefersReduced &&
        FLOATING_NODES.map((node) => (
          <motion.span
            key={node.id}
            style={{ left: node.left, top: node.top, width: node.size, height: node.size }}
            animate={{
              x: [0, node.dx, 0],
              y: [0, node.dy, 0],
              opacity: [0.3, 0.72, 0.3],
              scale: [1, 1.25, 1],
            }}
            transition={{
              repeat: Infinity,
              duration: node.duration,
              ease: 'easeInOut',
            }}
            className={`absolute rounded-full ${node.color} will-change-transform`}
          />
        ))}
    </div>
  );
}

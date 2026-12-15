import React, { useRef, useCallback } from 'react';
import { motion } from 'framer-motion';

export const SpotlightCard = React.memo(function SpotlightCard({
  children,
  className = '',
  innerClassName = '',
  spotlightColor = 'rgba(232, 67, 147, 0.14)',
  hoverLift = true,
  onClick,
  as = 'div',
  ...rest
}) {
  const cardRef = useRef(null);
  const glowRef = useRef(null);

  const handleMouseMove = useCallback((e) => {
    const el = cardRef.current;
    const glow = glowRef.current;
    if (!el || !glow) return;
    const rect = el.getBoundingClientRect();
    glow.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    glow.style.setProperty('--my', `${e.clientY - rect.top}px`);
    glow.style.opacity = '1';
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (glowRef.current) {
      glowRef.current.style.opacity = '0';
    }
  }, []);

  const MotionTag = motion[as] || motion.div;

  return (
    <MotionTag
      {...rest}
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      whileHover={hoverLift ? { y: -4 } : undefined}
      transition={{ type: 'spring', stiffness: 380, damping: 28 }}
      className={`relative overflow-hidden rounded-3xl glass-card transition-[border-color,box-shadow] duration-200 ${className}`}
    >
      <div
        ref={glowRef}
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px opacity-0 transition-opacity duration-300"
        style={{
          background: `radial-gradient(420px circle at var(--mx, 50%) var(--my, 50%), ${spotlightColor}, transparent 45%)`,
        }}
      />
      <div className={`relative z-10 h-full w-full ${innerClassName}`}>{children}</div>
    </MotionTag>
  );
});

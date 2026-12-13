import React, { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

export function AnimatedCounter({ value = 0, duration = 700, prefix = '', suffix = '', decimals = 0 }) {
  const shouldReduceMotion = useReducedMotion();
  const target = Number(value || 0);
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    if (shouldReduceMotion) {
      setDisplay(target);
      return undefined;
    }

    let frameId;
    const startVal = display;
    const diff = target - startVal;
    if (Math.abs(diff) < 0.01) {
      setDisplay(target);
      return undefined;
    }

    const startTime = performance.now();
    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(startVal + diff * eased);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setDisplay(target);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, duration, shouldReduceMotion]);

  const formatted = display.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

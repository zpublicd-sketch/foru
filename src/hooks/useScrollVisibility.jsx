import { useEffect, useRef, useState } from 'react';

/**
 * Tracks whether the viewport is near the top and whether floating chrome
 * (header, bottom dock, floating AI button) should be visible:
 * - Visible at top or bottom of page
 * - Hides when actively scrolling down
 * - Shows immediately when scrolling up
 * - Shows automatically once scrolling stops (even after small momentum ticks)
 */
export function useScrollVisibility(resetKey, { enabled = true } = {}) {
  const [atTop, setAtTop] = useState(true);
  const [visible, setVisible] = useState(true);
  const lastScrollY = useRef(0);
  const stopTimerRef = useRef(null);

  useEffect(() => {
    if (!enabled) return undefined;
    setAtTop(true);
    setVisible(true);
    lastScrollY.current = typeof window !== 'undefined' ? Math.max(0, window.scrollY) : 0;
  }, [resetKey, enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    let rafId = 0;

    const updateVisibility = () => {
      rafId = 0;
      const currentY = Math.max(0, window.scrollY);
      const delta = currentY - lastScrollY.current;
      const isTop = currentY <= 32;
      const docHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body?.scrollHeight || 0
      );
      const isBottom =
        docHeight > window.innerHeight + 40 &&
        window.innerHeight + currentY >= docHeight - 24;

      setAtTop((prev) => (prev === isTop ? prev : isTop));

      if (stopTimerRef.current) {
        clearTimeout(stopTimerRef.current);
        stopTimerRef.current = null;
      }

      if (isTop || isBottom) {
        setVisible((prev) => (prev ? prev : true));
      } else {
        if (delta > 4 && currentY > 72) {
          setVisible((prev) => (prev ? false : prev));
        } else if (delta < -4) {
          setVisible((prev) => (prev ? prev : true));
        }

        // Always re-arm the scroll-stop timer so tiny trailing scroll ticks
        // never leave the header, bottom bar, or AI button stuck hidden.
        stopTimerRef.current = setTimeout(() => {
          setVisible((prev) => (prev ? prev : true));
        }, 380);
      }

      if (Math.abs(delta) >= 4 || isTop || isBottom) {
        lastScrollY.current = currentY;
      }
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(updateVisibility);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
    };
  }, [enabled]);

  return { atTop, visible };
}

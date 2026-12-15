import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

function hasFixedAncestor(el) {
  if (typeof window === 'undefined') return false;
  let cur = el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    if (window.getComputedStyle(cur).position === 'fixed') return true;
    cur = cur.parentElement;
  }
  return false;
}

/**
 * Anchors a floating portal menu/popover directly to its trigger in document
 * coordinates (or viewport coordinates inside fixed containers) so page
 * scrolling moves the menu natively at 120fps with zero lag or snapping.
 */
export function useAnchoredPortal({ minWidth = 190, minSpaceBelow = 240, exactWidth = false } = {}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const anchorRef = useRef(null);
  const openUpRef = useRef(null);
  const isFixedRef = useRef(false);

  const computeCoords = useCallback(
    (preserveDirection = false) => {
      if (!triggerRef.current || typeof window === 'undefined') return null;
      const rect = triggerRef.current.getBoundingClientRect();
      const isFixed = hasFixedAncestor(triggerRef.current);
      isFixedRef.current = isFixed;

      const width = exactWidth ? minWidth : Math.max(rect.width, minWidth);
      const leftViewport = Math.min(rect.left, Math.max(12, window.innerWidth - width - 12));
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp =
        preserveDirection && openUpRef.current !== null
          ? openUpRef.current
          : spaceBelow < minSpaceBelow && rect.top > minSpaceBelow;

      openUpRef.current = openUp;

      const scrollX = isFixed ? 0 : window.scrollX;
      const scrollY = isFixed ? 0 : window.scrollY;

      return {
        position: isFixed ? 'fixed' : 'absolute',
        left: leftViewport + scrollX,
        top: (openUp ? rect.top - 8 : rect.bottom + 8) + scrollY,
        width,
        openUp,
      };
    },
    [exactWidth, minSpaceBelow, minWidth]
  );

  const syncPosition = useCallback(
    (preserveDirection = true) => {
      const next = computeCoords(preserveDirection);
      if (!next) return;
      if (anchorRef.current) {
        anchorRef.current.style.position = next.position;
        anchorRef.current.style.left = `${next.left}px`;
        anchorRef.current.style.top = `${next.top}px`;
        anchorRef.current.style.width = `${next.width}px`;
      }
      setCoords((prev) => {
        if (
          prev &&
          prev.position === next.position &&
          prev.left === next.left &&
          prev.top === next.top &&
          prev.width === next.width &&
          prev.openUp === next.openUp
        ) {
          return prev;
        }
        return next;
      });
    },
    [computeCoords]
  );

  useLayoutEffect(() => {
    if (!open) {
      openUpRef.current = null;
      return;
    }
    syncPosition(true);
  }, [open, syncPosition]);

  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handlePointerDown = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        popoverRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    let scrollRaf = 0;
    const handleScroll = (e) => {
      if (popoverRef.current?.contains(e.target)) return;
      // Document-level window scroll moves absolute portals natively without JS lag
      if (
        !isFixedRef.current &&
        (e.target === document || e.target === document.documentElement || e.target === document.body)
      ) {
        return;
      }
      if (scrollRaf) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = 0;
        syncPosition(true);
      });
    };
    const handleResize = () => syncPosition(false);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      if (scrollRaf) window.cancelAnimationFrame(scrollRaf);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [open, syncPosition]);

  const openMenu = useCallback(() => {
    openUpRef.current = null;
    const next = computeCoords(false);
    if (next) setCoords(next);
    setOpen(true);
  }, [computeCoords]);

  const closeMenu = useCallback(() => {
    setOpen(false);
  }, []);

  const toggleMenu = useCallback(() => {
    if (open) {
      setOpen(false);
    } else {
      openMenu();
    }
  }, [open, openMenu]);

  return {
    open,
    setOpen,
    openMenu,
    closeMenu,
    toggleMenu,
    coords,
    triggerRef,
    popoverRef,
    anchorRef,
  };
}

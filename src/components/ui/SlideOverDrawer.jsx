import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export function SlideOverDrawer({ open, onClose, title, subtitle = '', widthClass = 'max-w-lg', children }) {
  const [viewportStyle, setViewportStyle] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || typeof window === 'undefined' || !window.visualViewport) {
      setViewportStyle(null);
      return undefined;
    }

    const vv = window.visualViewport;
    const syncViewport = () => {
      // Track mobile soft-keyboard resize & offsetTop cleanly so drawers never clip off-screen
      if (window.innerWidth < 768) {
        setViewportStyle({
          top: `${vv.offsetTop}px`,
          height: `${vv.height}px`,
        });
      } else {
        setViewportStyle(null);
      }
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);

    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
    };
  }, [open]);

  useEffect(() => {
    if (!open || typeof document === 'undefined' || typeof window === 'undefined') return undefined;

    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    const prevHtmlOverflow = htmlEl.style.overflow;
    const prevBodyOverflow = bodyEl.style.overflow;
    const prevBodyPaddingRight = bodyEl.style.paddingRight;
    const prevHtmlOverscroll = htmlEl.style.overscrollBehavior;

    const scrollbarWidth = window.innerWidth - htmlEl.clientWidth;
    htmlEl.style.overflow = 'hidden';
    htmlEl.style.overscrollBehavior = 'none';
    bodyEl.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      bodyEl.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      htmlEl.style.overflow = prevHtmlOverflow;
      htmlEl.style.overscrollBehavior = prevHtmlOverscroll;
      bodyEl.style.overflow = prevBodyOverflow;
      bodyEl.style.paddingRight = prevBodyPaddingRight;
    };
  }, [open]);

  const { isRtl } = useLanguage();
  const offscreenX = isRtl ? '-100%' : '100%';

  const drawerNode = (
    <AnimatePresence>
      {open && (
        <div
          style={viewportStyle || undefined}
          className={`fixed inset-x-0 z-[80] flex justify-end overscroll-none ${
            viewportStyle ? '' : 'top-0 h-[100dvh]'
          }`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm touch-none overscroll-none"
          />
          <motion.aside
            initial={{ x: offscreenX }}
            animate={{ x: 0 }}
            exit={{ x: offscreenX }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className={`relative z-10 w-full ${widthClass} h-full max-h-full min-h-0 bg-white dark:bg-[#0D1017] border-s border-slate-200 dark:border-white/10 shadow-2xl flex flex-col overscroll-contain`}
          >
            <div className="shrink-0 px-5 sm:px-6 py-4 sm:py-5 border-b border-slate-200 dark:border-white/10 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {title}
                </h2>
                {subtitle ? (
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {subtitle}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 transition-colors shrink-0"
                aria-label="Close drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 flex flex-col overflow-y-auto overscroll-contain p-4 sm:p-6">
              {children}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return drawerNode;
  return createPortal(drawerNode, document.body);
}

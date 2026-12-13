import React from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { LoopaLogo } from './LoopaLogo';

export function PageLoader({ label }) {
  const prefersReduced = useReducedMotion();
  const docLang = typeof document !== 'undefined' ? document.documentElement.lang : 'en';
  const displayLabel =
    label ||
    (docLang === 'ar'
      ? 'جاري تحميل LOOPA...'
      : docLang === 'fr'
        ? 'Chargement de LOOPA...'
        : 'Loading LOOPA...');
  const subtitle =
    docLang === 'ar'
      ? 'مزامنة معدات LOOPA في المغرب...'
      : docLang === 'fr'
        ? 'Synchronisation du matériel LOOPA...'
        : 'Syncing Moroccan circular gear...';

  const overlay = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#FAFAFA]/95 dark:bg-[#090B10]/95 backdrop-blur-2xl px-4 select-none"
    >
      <div className="relative flex items-center justify-center">
        <div
          aria-hidden="true"
          className="absolute -inset-6 rounded-full bg-gradient-to-tr from-[#E84393]/25 via-[#F97316]/20 to-emerald-500/15 blur-2xl animate-pulse"
        />
        <div className="relative z-10 w-16 h-16 flex items-center justify-center rounded-full glass-panel border border-[#E84393]/30 shadow-glow">
          <motion.div
            animate={prefersReduced ? undefined : { rotate: 360 }}
            transition={{ repeat: Infinity, duration: 2.4, ease: 'linear' }}
            className="flex items-center justify-center w-10 h-10"
          >
            <LoopaLogo size={38} showWordmark={false} />
          </motion.div>
        </div>
      </div>

      <p className="mt-5 font-display font-bold text-sm tracking-wide text-slate-900 dark:text-white">
        {displayLabel}
      </p>
      <div className="mt-2.5 w-44 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
        <motion.div
          className="h-full w-1/2 rounded-full bg-loop-gradient"
          initial={{ x: '-100%' }}
          animate={prefersReduced ? { x: '50%' } : { x: ['-100%', '220%'] }}
          transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }}
        />
      </div>
      <p className="mt-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">{subtitle}</p>
    </motion.div>
  );

  if (typeof document === 'undefined') return overlay;
  return createPortal(overlay, document.body);
}

/**
 * Shows PageLoader only if a lazy route / async view takes longer than delayMs
 * (avoids flashing on instant local transitions while handling slow networks).
 */
export function DelayedPageLoader({ label, delayMs = 180 }) {
  const [show, setShow] = React.useState(delayMs <= 0);

  React.useEffect(() => {
    if (delayMs <= 0) return undefined;
    const id = setTimeout(() => setShow(true), delayMs);
    return () => clearTimeout(id);
  }, [delayMs]);

  return show ? <PageLoader label={label} /> : null;
}

export function TopProgressBar({ active = false }) {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed top-0 inset-x-0 z-[95] h-1 bg-transparent overflow-hidden pointer-events-none"
        >
          <motion.div
            className="h-full w-1/3 bg-loop-gradient shadow-glow"
            initial={{ x: '-100%' }}
            animate={{ x: '340%' }}
            transition={{ repeat: Infinity, duration: 1.05, ease: 'easeInOut' }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SkeletonGrid({ count = 6 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-3xl glass-panel p-3 space-y-3 animate-pulse"
        >
          <div className="rounded-2xl bg-slate-200/70 dark:bg-white/10 aspect-[4/3]" />
          <div className="px-1 space-y-2 pb-2">
            <div className="h-3 w-28 rounded-full bg-slate-200/70 dark:bg-white/10" />
            <div className="h-4 w-3/4 rounded-full bg-slate-200/80 dark:bg-white/15" />
            <div className="h-3 w-1/2 rounded-full bg-slate-200/60 dark:bg-white/10" />
            <div className="pt-2 flex items-center justify-between">
              <div className="h-5 w-20 rounded-full bg-slate-200/80 dark:bg-white/15" />
              <div className="h-8 w-24 rounded-xl bg-slate-200/80 dark:bg-white/15" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

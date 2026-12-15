import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, Sparkles, X } from 'lucide-react';
import { useLanguage } from './LanguageContext';
import { UserAvatar } from '../components/ui/UserAvatar';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const { isRtl } = useLanguage();
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ title, description = '', type = 'info', duration = 3600, avatarUrl = '', avatarName = '', onClick = null }) => {
      const key = `${type}::${title}::${description}`;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      setToasts((prev) => {
        const existing = prev.find((t) => t.key === key);
        if (existing) {
          const oldTimer = timersRef.current.get(existing.id);
          if (oldTimer) clearTimeout(oldTimer);
          const nextId = existing.id;
          if (duration > 0) {
            timersRef.current.set(
              nextId,
              setTimeout(() => dismissToast(nextId), duration)
            );
          }
          return prev.map((t) =>
            t.id === nextId ? { ...t, count: (t.count || 1) + 1 } : t
          );
        }

        // Keep at most 2 compact notifications on screen at once so nothing clutters the UI
        const trimmed = prev.slice(-1);
        const removed = prev.slice(0, -1);
        removed.forEach((r) => {
          const tmr = timersRef.current.get(r.id);
          if (tmr) {
            clearTimeout(tmr);
            timersRef.current.delete(r.id);
          }
        });

        if (duration > 0) {
          timersRef.current.set(
            id,
            setTimeout(() => dismissToast(id), duration)
          );
        }
        return [...trimmed, { id, key, title, description, type, count: 1, avatarUrl, avatarName, onClick }];
      });

      return id;
    },
    [dismissToast]
  );

  return (
    <ToastContext.Provider value={{ addToast, dismissToast }}>
      {children}
      {/* Sleek logical-start bottom toast pills (bottom-left in EN/FR, bottom-right in AR) */}
      <div className="fixed bottom-20 md:bottom-6 start-4 sm:start-6 z-[95] flex flex-col items-start gap-2 max-w-sm w-[calc(100%-2rem)] sm:w-auto pointer-events-none">
        <AnimatePresence mode="popLayout">
          {toasts.map((toast) => {
            const Icon =
              toast.type === 'success'
                ? CheckCircle2
                : toast.type === 'error'
                  ? AlertCircle
                  : toast.type === 'realtime'
                    ? Sparkles
                    : Info;
            const iconBg =
              toast.type === 'success'
                ? 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400'
                : toast.type === 'error'
                  ? 'bg-rose-500/15 text-rose-500 dark:text-rose-400'
                  : toast.type === 'realtime'
                    ? 'bg-[#E84393]/15 text-[#F97316]'
                    : 'bg-sky-500/15 text-sky-500 dark:text-sky-400';
            const borderTone =
              toast.type === 'success'
                ? 'border-emerald-500/35'
                : toast.type === 'error'
                  ? 'border-rose-500/35'
                  : toast.type === 'realtime'
                    ? 'border-[#E84393]/40'
                    : 'border-slate-200 dark:border-white/15';

            return (
              <motion.div
                layout
                key={toast.id}
                initial={{ opacity: 0, x: isRtl ? 18 : -18, scale: 0.94 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: isRtl ? 16 : -16, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                className={`pointer-events-auto max-w-sm w-full sm:w-auto min-w-[260px] rounded-2xl bg-white/95 dark:bg-[#141822]/95 backdrop-blur-2xl shadow-[0_14px_40px_rgba(15,23,42,0.14)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.5)] border ${borderTone} px-3.5 py-2.5 flex items-center gap-2.5 text-start ${toast.onClick ? 'cursor-pointer hover:border-[#E84393]/60' : ''}`}
                onClick={
                  toast.onClick
                    ? () => {
                        toast.onClick();
                        dismissToast(toast.id);
                      }
                    : undefined
                }
              >
                {toast.avatarName ? (
                  <UserAvatar
                    src={toast.avatarUrl}
                    name={toast.avatarName}
                    sizeClass="w-8 h-8"
                    textClass="font-bold text-[11px]"
                    imgClassName="border border-white/20"
                  />
                ) : (
                  <span className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">
                      {toast.title}
                    </p>
                    {toast.count > 1 && (
                      <span className="rounded-full bg-slate-200 dark:bg-white/15 px-1.5 py-0.5 text-[9px] font-mono font-bold text-slate-700 dark:text-slate-200 shrink-0">
                        ×{toast.count}
                      </span>
                    )}
                  </div>
                  {toast.description ? (
                    <p className="text-[11px] text-slate-500 dark:text-slate-300 mt-0.5 leading-snug line-clamp-2">
                      {toast.description}
                    </p>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissToast(toast.id);
                  }}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors shrink-0"
                  aria-label="Close notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

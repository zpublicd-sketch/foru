import React, { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useAnchoredPortal } from '../../hooks/useAnchoredPortal';
import { useLanguage } from '../../context/LanguageContext';

/**
 * Modern frosted-glass custom dropdown select using a fixed portal menu so it is
 * never clipped by overflow-hidden cards or drawers.
 */
export function ModernSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Select...',
  icon: Icon,
  disabled = false,
  variant = 'default', // 'default' | 'inline'
  ariaLabel,
  className = '',
  menuMinWidth = 190,
  searchable,
  searchPlaceholder,
}) {
  const { tr } = useLanguage();
  const listId = useId();
  const [searchQuery, setSearchQuery] = useState('');
  const {
    open,
    closeMenu,
    toggleMenu,
    coords,
    triggerRef,
    popoverRef: menuRef,
    anchorRef,
  } = useAnchoredPortal({ minWidth: menuMinWidth, minSpaceBelow: 240 });

  const isSearchable = typeof searchable === 'boolean' ? searchable : options.length > 9;

  useEffect(() => {
    if (!open) setSearchQuery('');
  }, [open]);

  const filteredOptions = useMemo(() => {
    if (!isSearchable || !searchQuery.trim()) return options;
    const q = searchQuery.trim().toLowerCase();
    return options.filter((opt) => {
      const hay = `${opt.label || ''} ${opt.value || ''} ${opt.searchTerms || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [isSearchable, options, searchQuery]);

  const selectedOption = options.find((opt) => String(opt.value) === String(value));

  const handleToggle = () => {
    if (!disabled) toggleMenu();
  };

  const handleSelect = (val) => {
    closeMenu();
    if (onChange) {
      onChange({ target: { value: val } });
    }
  };

  const triggerClasses =
    variant === 'inline'
      ? `w-full h-full inline-flex items-center justify-between gap-2 rounded-none px-3 py-2 text-xs sm:text-sm font-medium bg-transparent focus:outline-none transition-colors duration-200 ${
          open
            ? 'text-slate-950 dark:text-white'
            : 'text-slate-800 dark:text-slate-100 hover:text-slate-950 dark:hover:text-white'
        }`
      : variant === 'pill'
        ? `inline-flex items-center justify-between gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-mono font-bold focus:outline-none transition-colors duration-200 border ${
            open
              ? 'bg-white dark:bg-[#141824] border-[#E84393]/70 text-slate-950 dark:text-white shadow-sm'
              : 'bg-slate-900/[0.06] dark:bg-white/[0.08] border-transparent text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/15 hover:text-slate-950 dark:hover:text-white'
          }`
        : `w-full inline-flex items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm font-medium focus:outline-none transition-all duration-200 border ${
            open
              ? 'bg-white dark:bg-[#121622] border-[#E84393]/70 ring-4 ring-[#E84393]/15 text-slate-900 dark:text-white shadow-sm'
              : 'bg-slate-50/90 dark:bg-[#0D1017]/90 border-slate-200/90 dark:border-white/10 text-slate-800 dark:text-slate-100 hover:border-slate-300 dark:hover:border-white/20'
          }`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={handleToggle}
        className={`${triggerClasses} disabled:opacity-45 disabled:cursor-not-allowed ${className}`}
      >
        <span className={`inline-flex items-center ${variant === 'pill' ? 'gap-1.5' : 'gap-2'} min-w-0 truncate`}>
          {Icon && <Icon className={`${variant === 'pill' ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0 text-[#F97316]`} />}
          <span className="truncate">
            {selectedOption ? selectedOption.shortLabel || selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`${variant === 'pill' ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0 text-slate-400 transition-transform duration-200 ${
            open ? 'rotate-180 text-[#E84393]' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <div
                ref={anchorRef}
                style={{
                  position: coords.position,
                  left: coords.left,
                  top: coords.top,
                  width: coords.width,
                  height: 0,
                }}
                className="z-[90]"
              >
                <motion.div
                  ref={menuRef}
                  id={listId}
                  role="listbox"
                  initial={{ opacity: 0, y: coords.openUp ? 6 : -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  style={coords.openUp ? { position: 'absolute', bottom: 0, left: 0, right: 0 } : undefined}
                  className="max-h-72 overflow-y-auto no-scrollbar rounded-2xl bg-white/95 dark:bg-[#141824]/95 backdrop-blur-2xl border border-slate-200/90 dark:border-white/15 shadow-[0_20px_50px_rgba(15,23,42,0.18)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.65)] p-1.5 space-y-0.5"
                >
                  {isSearchable && (
                    <div className="sticky top-0 z-10 pb-1.5 mb-1 bg-white/95 dark:bg-[#141824]/95 backdrop-blur-xl border-b border-slate-200/70 dark:border-white/10">
                      <div className="relative flex items-center">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 pointer-events-none" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          onKeyDown={(e) => e.stopPropagation()}
                          placeholder={searchPlaceholder || tr('Search location...', 'Rechercher...', 'ابحث هنا...')}
                          className="w-full rounded-xl bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 ps-8 pe-7 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#E84393]/60"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Clear filter"
                            className="absolute end-2 p-0.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {filteredOptions.length === 0 ? (
                    <p className="px-3 py-4 text-center text-xs text-slate-400">
                      {tr('No matching locations', 'Aucun résultat', 'لا توجد نتائج مطابقة')}
                    </p>
                  ) : (
                    filteredOptions.map((opt) => {
                      const isSelected = String(opt.value) === String(value);
                      return (
                        <button
                          key={String(opt.value)}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleSelect(opt.value)}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-start text-xs sm:text-sm transition-colors ${
                            isSelected
                              ? 'bg-gradient-to-r from-[#E84393]/15 to-[#F97316]/15 text-[#E84393] dark:text-white font-semibold'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-[#E84393]" />}
                        </button>
                      );
                    })
                  )}
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { useSiteSettings } from './SiteSettingsContext';

const UIContext = createContext(null);

export function UIProvider({ children }) {
  const { isAdmin } = useAuth();
  const { aiEnabled } = useSiteSettings();
  const [aiOpen, setAiOpen] = useState(false);

  const openAI = useCallback(() => {
    if (!isAdmin && aiEnabled) setAiOpen(true);
  }, [isAdmin, aiEnabled]);

  const closeAI = useCallback(() => setAiOpen(false), []);

  useEffect(() => {
    if (isAdmin || !aiEnabled) {
      setAiOpen(false);
      return undefined;
    }
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAiOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAdmin, aiEnabled]);

  return (
    <UIContext.Provider value={{ aiOpen, setAiOpen, openAI, closeAI }}>
      {children}
    </UIContext.Provider>
  );
}

export function useUI() {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error('useUI must be used inside UIProvider');
  return ctx;
}

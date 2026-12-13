import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';

const UIContext = createContext(null);

export function UIProvider({ children }) {
  const { isAdmin } = useAuth();
  const [aiOpen, setAiOpen] = useState(false);

  const openAI = useCallback(() => {
    if (!isAdmin) setAiOpen(true);
  }, [isAdmin]);

  const closeAI = useCallback(() => setAiOpen(false), []);

  useEffect(() => {
    if (isAdmin) {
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
  }, [isAdmin]);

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

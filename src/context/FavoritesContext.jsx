import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { useLanguage } from './LanguageContext';

const FavoritesContext = createContext(null);

export function FavoritesProvider({ children }) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const { tr } = useLanguage();
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchFavorites = useCallback(async () => {
    if (!supabase || !user?.id) {
      setFavoriteIds([]);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('favorites')
      .select('item_id')
      .eq('user_id', user.id);
    setLoading(false);
    if (!error && Array.isArray(data)) {
      setFavoriteIds(data.map((r) => r.item_id));
    }
  }, [user?.id]);

  useEffect(() => {
    fetchFavorites();
    if (!supabase || !user?.id) return undefined;

    const subId = Math.random().toString(36).slice(2, 8);
    const channel = supabase
      .channel(`favorites-${user.id}-${subId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'favorites', filter: `user_id=eq.${user.id}` },
        fetchFavorites
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, fetchFavorites]);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const toggleFavorite = useCallback(
    async (itemId) => {
      if (!itemId) return false;
      if (!supabase || !user?.id) {
        addToast({
          title: tr('Sign in to save items', 'Connectez-vous pour enregistrer', 'سجل الدخول لحفظ العناصر'),
          type: 'info',
        });
        return false;
      }

      const exists = favoriteSet.has(itemId);
      setFavoriteIds((prev) => (exists ? prev.filter((id) => id !== itemId) : [...prev, itemId]));

      if (exists) {
        const { error } = await supabase
          .from('favorites')
          .delete()
          .eq('user_id', user.id)
          .eq('item_id', itemId);
        if (error) {
          setFavoriteIds((prev) => [...prev, itemId]);
          addToast({ title: error.message, type: 'error' });
          return false;
        }
        addToast({ title: tr('Removed from saved', 'Retiré des favoris', 'تمت الإزالة من المحفوظات'), type: 'info' });
      } else {
        const { error } = await supabase
          .from('favorites')
          .insert({ user_id: user.id, item_id: itemId });
        if (error) {
          setFavoriteIds((prev) => prev.filter((id) => id !== itemId));
          addToast({ title: error.message, type: 'error' });
          return false;
        }
        addToast({ title: tr('Saved to favorites!', 'Ajouté aux favoris !', 'تم الحفظ في المفضلة!'), type: 'success' });
      }
      return true;
    },
    [user?.id, favoriteSet, addToast, tr]
  );

  const isFavorite = useCallback((itemId) => favoriteSet.has(itemId), [favoriteSet]);

  const value = useMemo(
    () => ({
      favoriteIds,
      favoriteSet,
      isFavorite,
      toggleFavorite,
      loading,
      refetch: fetchFavorites,
    }),
    [favoriteIds, favoriteSet, isFavorite, toggleFavorite, loading, fetchFavorites]
  );

  return (
    <FavoritesContext.Provider value={value}>
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  const ctx = useContext(FavoritesContext);
  if (!ctx) {
    return {
      favoriteIds: [],
      favoriteSet: new Set(),
      isFavorite: () => false,
      toggleFavorite: async () => false,
      loading: false,
      refetch: async () => {},
    };
  }
  return ctx;
}

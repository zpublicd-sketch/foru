import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchPublicProfilesMap, isSupabaseConfigured, supabase } from '../lib/supabase';
import { useToast } from '../context/ToastContext';

const PUBLIC_ITEM_CARD_COLUMNS =
  'id, owner_id, title, description, category, condition, daily_price_mad, deposit_mad, quality_score, city, city_id, neighborhood, neighborhood_id, approx_lat, approx_lng, photos, delivery_available, allows_delivery, allows_pickup, instant_booking, last_minute_discount_pct, resell_enabled, resell_price_mad, is_featured, status, created_at';

export function useRealtimeItems({ ownerId = null, enableToastOnInsert = true } = {}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { addToast } = useToast();
  const instanceIdRef = useRef(Math.random().toString(36).slice(2, 7));

  const fetchItems = useCallback(async ({ silent = false } = {}) => {
    if (!isSupabaseConfigured || !supabase) {
      setItems([]);
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    let query = supabase
      .from('items')
      .select(PUBLIC_ITEM_CARD_COLUMNS)
      .order('is_featured', { ascending: false })
      .order('created_at', { ascending: false });

    if (ownerId) {
      query = query.eq('owner_id', ownerId);
    }

    const { data, error: fetchError } = await query;

    if (fetchError) {
      setError(fetchError.message);
    } else {
      const rows = data || [];
      const ownerMap = await fetchPublicProfilesMap(rows.map((r) => r.owner_id));
      setItems(rows.map((r) => ({ ...r, owner: ownerMap[r.owner_id] || r.owner || null })));
      setError(null);
    }
    setLoading(false);
  }, [ownerId]);

  useEffect(() => {
    fetchItems();

    if (!isSupabaseConfigured || !supabase) return undefined;

    const channel = supabase
      .channel(`realtime-items-${ownerId || 'all'}-${instanceIdRef.current}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, async (payload) => {
        if (payload.eventType === 'INSERT') {
          if (ownerId && payload.new.owner_id !== ownerId) return;
          const ownerMap = await fetchPublicProfilesMap([payload.new.owner_id]);
          const inserted = { ...payload.new, owner: ownerMap[payload.new.owner_id] || null };
          setItems((prev) => {
            if (prev.some((i) => i.id === inserted.id)) return prev;
            return [inserted, ...prev];
          });

          if (enableToastOnInsert && inserted.status === 'available') {
            addToast({
              title: `New item just looped in ${inserted.city || 'Morocco'}`,
              description: `${inserted.title} • ${inserted.daily_price_mad} MAD/day`,
              type: 'realtime',
            });
          }
        } else if (payload.eventType === 'UPDATE') {
          setItems((prev) => {
            const oldItem = prev.find((i) => i.id === payload.new.id);
            if (enableToastOnInsert && oldItem && oldItem.status !== 'available' && payload.new.status === 'available') {
              addToast({
                title: `Approved & live in ${payload.new.city || 'Morocco'}`,
                description: `${payload.new.title} • ${payload.new.daily_price_mad} MAD/day`,
                type: 'realtime',
              });
            }
            return prev.map((item) => (item.id === payload.new.id ? { ...item, ...payload.new } : item));
          });
        } else if (payload.eventType === 'DELETE') {
          setItems((prev) => prev.filter((item) => item.id !== payload.old.id));
        }
      })
      .subscribe();

    const broadcastSyncChannel = supabase
      .channel('items-live-sync')
      .on('broadcast', { event: 'sync' }, ({ payload }) => {
        const incoming = payload?.item;
        if (payload?.event === 'insert' && incoming?.id && (!ownerId || incoming.owner_id === ownerId)) {
          let addedNew = false;
          setItems((prev) => {
            if (prev.some((i) => i.id === incoming.id)) return prev;
            addedNew = true;
            return [incoming, ...prev];
          });
          if (addedNew && enableToastOnInsert && incoming.status === 'available') {
            addToast({
              title: `New item just looped in ${incoming.city || 'Morocco'}`,
              description: `${incoming.title} • ${incoming.daily_price_mad} MAD/day`,
              type: 'realtime',
            });
          }
        }
        fetchItems({ silent: true });
      })
      .subscribe();

    const onFocus = () => {
      if (document.visibilityState !== 'hidden') {
        fetchItems({ silent: true });
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);

    const pollTimer = setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        fetchItems({ silent: true });
      }
    }, 10000);

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(broadcastSyncChannel);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      clearInterval(pollTimer);
    };
  }, [fetchItems, ownerId, enableToastOnInsert, addToast]);

  return useMemo(
    () => ({ items, loading, error, refetch: fetchItems }),
    [items, loading, error, fetchItems]
  );
}

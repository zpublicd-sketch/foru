import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchPublicProfilesMap, isSupabaseConfigured, supabase } from '../lib/supabase';

const BOOKING_SAFE_COLUMNS =
  'id, booking_code, item_id, renter_id, owner_id, start_date, end_date, days_count, base_amount_mad, discount_mad, delivery_requested, delivery_fee_mad, platform_commission_mad, deposit_mad, total_paid_mad, points_earned, status, is_group_rental, group_members, proof_receipt, created_at, updated_at';

export function useRealtimeBookings({ userId = null, itemId = null, scope = 'default' } = {}) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const instanceIdRef = useRef(Math.random().toString(36).slice(2, 8));

  const fetchBookings = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || (!userId && !itemId)) {
      setBookings([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    // Public item availability lookup via privacy-safe RPC (returns dates/status only, no PII or OTPs)
    if (itemId && !userId) {
      const { data: rpcDates, error: rpcErr } = await supabase.rpc('get_item_booked_dates', { p_item_id: itemId });
      if (!rpcErr && Array.isArray(rpcDates)) {
        setError(null);
        setBookings(rpcDates);
        setLoading(false);
        return;
      }
      setError(rpcErr?.message || null);
      setBookings([]);
      setLoading(false);
      return;
    }

    let query = supabase
      .from('bookings')
      .select(`${BOOKING_SAFE_COLUMNS}, item:items(id, title, photos, city, neighborhood, daily_price_mad, category, deposit_mad)`)
      .order('created_at', { ascending: false });

    if (itemId) {
      query = query.eq('item_id', itemId);
    } else if (userId) {
      query = query.or(`renter_id.eq.${userId},owner_id.eq.${userId}`);
    }

    const { data, error: fetchError } = await query;

    if (fetchError) {
      setError(fetchError.message);
      setBookings([]);
    } else {
      const rows = data || [];
      const userIds = rows.flatMap((b) => [b.renter_id, b.owner_id]);
      const profileMap = await fetchPublicProfilesMap(userIds);
      setError(null);
      setBookings(
        rows.map((b) => ({
          ...b,
          renter: profileMap[b.renter_id] || b.renter || null,
          owner: profileMap[b.owner_id] || b.owner || null,
        }))
      );
    }
    setLoading(false);
  }, [userId, itemId]);

  useEffect(() => {
    fetchBookings();
    if (!isSupabaseConfigured || !supabase || (!userId && !itemId)) return undefined;

    const channel = supabase
      .channel(`realtime-bookings-${scope}-${itemId || userId || 'all'}-${instanceIdRef.current}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => {
        fetchBookings();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchBookings, userId, itemId, scope]);

  return useMemo(
    () => ({ bookings, loading, error, refetch: fetchBookings }),
    [bookings, loading, error, fetchBookings]
  );
}

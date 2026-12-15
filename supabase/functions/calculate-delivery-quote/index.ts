import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MIN_DELIVERY_FEE = 10;
const MAX_LOCAL_DELIVERY_KM = 50;
const URBAN_ROAD_FACTOR = 1.25;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return R * c;
}

async function fetchOsrmDrivingKm(
  sellerLat: number,
  sellerLng: number,
  renterLat: number,
  renterLng: number
): Promise<{ km: number; source: 'osrm' | 'haversine' }> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${sellerLng},${sellerLat};${renterLng},${renterLat}?overview=false`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const data = await res.json();
      const meters = data?.routes?.[0]?.distance;
      if (typeof meters === 'number' && Number.isFinite(meters) && meters >= 0) {
        return { km: meters / 1000, source: 'osrm' };
      }
    }
  } catch {
    // Fallback to urban-factored Haversine if OSRM is unreachable or timed out
  }
  return {
    km: haversineKm(sellerLat, sellerLng, renterLat, renterLng) * URBAN_ROAD_FACTOR,
    source: 'haversine',
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  try {
    const body = await req.json();
    const itemId = String(body?.item_id || '').trim();
    const renterLat = Number(body?.renter_lat);
    const renterLng = Number(body?.renter_lng);
    const multiplier = Number(body?.multiplier) >= 2 ? 2 : 1;

    if (!itemId) {
      return jsonResponse({ ok: false, error: 'item_id is required' }, 400);
    }
    if (
      !Number.isFinite(renterLat) ||
      !Number.isFinite(renterLng) ||
      renterLat < -90 ||
      renterLat > 90 ||
      renterLng < -180 ||
      renterLng > 180
    ) {
      return jsonResponse({ ok: false, error: 'Valid renter_lat and renter_lng are required' }, 400);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    if (!supabaseUrl || !serviceKey) {
      return jsonResponse({ ok: false, error: 'Server configuration error' }, 500);
    }

    const admin = createClient(supabaseUrl, serviceKey);
    const { data: item, error: itemErr } = await admin
      .from('items')
      .select('id, city, neighborhood, latitude, longitude, approx_lat, approx_lng, delivery_available, allows_delivery')
      .eq('id', itemId)
      .maybeSingle();

    if (itemErr || !item) {
      return jsonResponse({ ok: false, error: 'Item not found' }, 404);
    }
    if (item.delivery_available === false || item.allows_delivery === false) {
      return jsonResponse({
        ok: false,
        delivery_available: false,
        error: 'Door-to-door delivery is not available for this listing.',
      }, 400);
    }

    const { data: privLoc } = await admin
      .from('item_private_locations')
      .select('exact_lat, exact_lng')
      .eq('item_id', itemId)
      .maybeSingle();

    const sellerLat = Number(privLoc?.exact_lat ?? item.approx_lat ?? item.latitude ?? 33.5883);
    const sellerLng = Number(privLoc?.exact_lng ?? item.approx_lng ?? item.longitude ?? -7.6324);

    const { km: rawKm, source } = await fetchOsrmDrivingKm(sellerLat, sellerLng, renterLat, renterLng);
    const distanceKm = Math.round(rawKm * 10) / 10;

    const approximateZone = [item.city, item.neighborhood].filter(Boolean).join(' • ') || 'Casablanca';

    if (distanceKm > MAX_LOCAL_DELIVERY_KM) {
      return jsonResponse({
        ok: true,
        max_exceeded: true,
        distance_km: distanceKm,
        rate_per_km: 3,
        tier_label: '> 50 km',
        delivery_fee: 0,
        min_fee_applied: false,
        multiplier,
        source,
        approximate_zone: approximateZone,
        message: 'Outside 50 km local delivery zone — choose self-pickup or contact owner.',
      });
    }

    const ratePerKm = distanceKm <= 10 ? 2 : 3;
    const tierLabel = distanceKm <= 10 ? '≤ 10 km Rate: 2 MAD/km' : '> 10 km Rate: 3 MAD/km';
    const rawFee = Math.round(distanceKm * ratePerKm * multiplier * 100) / 100;
    const minFeeApplied = rawFee < MIN_DELIVERY_FEE;
    const deliveryFee = minFeeApplied ? MIN_DELIVERY_FEE : Math.round(rawFee);

    // Privacy: NEVER return seller's exact latitude or longitude
    return jsonResponse({
      ok: true,
      max_exceeded: false,
      distance_km: distanceKm,
      rate_per_km: ratePerKm,
      tier_label: tierLabel,
      delivery_fee: deliveryFee,
      min_fee_applied: minFeeApplied,
      multiplier,
      source,
      approximate_zone: approximateZone,
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});

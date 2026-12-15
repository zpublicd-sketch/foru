-- ============================================================================
-- LOOPA — Step 3 Upgrade: Private Seller Locations, Owner Availability &
-- Idempotent Atomic Item Publishing RPC
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- 1. EXTEND ITEMS TABLE (Public Approximate Location & Handover Rules)
-- ============================================================================

ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS city_id TEXT DEFAULT 'casablanca',
  ADD COLUMN IF NOT EXISTS neighborhood_id TEXT DEFAULT 'maarif',
  ADD COLUMN IF NOT EXISTS approx_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS approx_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS allows_delivery BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS allows_pickup BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS min_notice_hours INTEGER NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS min_rental_days INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS idempotency_key UUID;

ALTER TABLE public.items DROP CONSTRAINT IF EXISTS items_min_notice_hours_check;
ALTER TABLE public.items
  ADD CONSTRAINT items_min_notice_hours_check CHECK (min_notice_hours IN (2, 24, 48));

ALTER TABLE public.items DROP CONSTRAINT IF EXISTS items_min_rental_days_check;
ALTER TABLE public.items
  ADD CONSTRAINT items_min_rental_days_check CHECK (min_rental_days BETWEEN 1 AND 30);

ALTER TABLE public.items DROP CONSTRAINT IF EXISTS items_handover_option_check;
ALTER TABLE public.items
  ADD CONSTRAINT items_handover_option_check CHECK (allows_delivery OR allows_pickup);

ALTER TABLE public.items DROP CONSTRAINT IF EXISTS items_status_check;
UPDATE public.items
SET status = 'available'
WHERE status IS NULL
   OR status NOT IN (
     'available',
     'rented',
     'maintenance',
     'sold',
     'pending_review',
     'pending_verification',
     'changes_requested',
     'under_review',
     'rejected',
     'reported'
   );
ALTER TABLE public.items
  ADD CONSTRAINT items_status_check CHECK (
    status IN (
      'available',
      'rented',
      'maintenance',
      'sold',
      'pending_review',
      'pending_verification',
      'changes_requested',
      'under_review',
      'rejected',
      'reported'
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_items_owner_idempotency
  ON public.items (owner_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- ============================================================================
-- 2. PRIVATE LOCATION TABLE (Strictly Owner-Only & Server-Side RPC Access)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.item_private_locations (
  item_id UUID PRIMARY KEY REFERENCES public.items(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  exact_lat DOUBLE PRECISION NOT NULL CHECK (exact_lat BETWEEN 21.0 AND 36.0),
  exact_lng DOUBLE PRECISION NOT NULL CHECK (exact_lng BETWEEN -17.1 AND -0.9),
  private_pickup_notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_item_private_locations_owner
  ON public.item_private_locations (owner_id);

DROP TRIGGER IF EXISTS trg_item_private_locations_updated ON public.item_private_locations;
CREATE TRIGGER trg_item_private_locations_updated
  BEFORE UPDATE ON public.item_private_locations
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.item_private_locations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Private locations readable by owner only" ON public.item_private_locations;
CREATE POLICY "Private locations readable by owner only"
  ON public.item_private_locations FOR SELECT
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "Private locations insertable by owner only" ON public.item_private_locations;
CREATE POLICY "Private locations insertable by owner only"
  ON public.item_private_locations FOR INSERT
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Private locations updatable by owner only" ON public.item_private_locations;
CREATE POLICY "Private locations updatable by owner only"
  ON public.item_private_locations FOR UPDATE
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Private locations deletable by owner only" ON public.item_private_locations;
CREATE POLICY "Private locations deletable by owner only"
  ON public.item_private_locations FOR DELETE
  USING (owner_id = auth.uid());

REVOKE ALL ON public.item_private_locations FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.item_private_locations TO authenticated;

-- Backfill existing items coordinates into item_private_locations + jittered approx_lat/approx_lng
INSERT INTO public.item_private_locations (item_id, owner_id, exact_lat, exact_lng, private_pickup_notes)
SELECT
  i.id,
  i.owner_id,
  LEAST(36.0, GREATEST(21.0, COALESCE(i.latitude, 33.5883))),
  LEAST(-0.9, GREATEST(-17.1, COALESCE(i.longitude, -7.6324))),
  ''
FROM public.items i
ON CONFLICT (item_id) DO NOTHING;

UPDATE public.items i
SET
  city_id = COALESCE(NULLIF(i.city_id, ''), lower(regexp_replace(COALESCE(i.city, 'casablanca'), '[^a-zA-Z0-9]+', '_', 'g'))),
  neighborhood_id = COALESCE(NULLIF(i.neighborhood_id, ''), lower(regexp_replace(COALESCE(i.neighborhood, 'maarif'), '[^a-zA-Z0-9]+', '_', 'g'))),
  allows_delivery = COALESCE(i.delivery_available, TRUE),
  approx_lat = COALESCE(i.approx_lat, COALESCE(i.latitude, 33.5883) + (0.0028 + random() * 0.0017) * CASE WHEN random() < 0.5 THEN -1 ELSE 1 END),
  approx_lng = COALESCE(i.approx_lng, COALESCE(i.longitude, -7.6324) + (0.0028 + random() * 0.0017) * CASE WHEN random() < 0.5 THEN -1 ELSE 1 END);

-- ============================================================================
-- 3. ENSURE item_blocked_dates HAS source & VALIDITY CONSTRAINTS
-- ============================================================================

ALTER TABLE public.item_blocked_dates
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'owner_block';

-- ============================================================================
-- 4. UPDATE calculate_delivery_quote TO READ PRIVATE EXACT COORDS SERVER-SIDE
-- ============================================================================

CREATE OR REPLACE FUNCTION public.calculate_delivery_quote(
  p_item_id UUID,
  p_renter_lat DOUBLE PRECISION,
  p_renter_lng DOUBLE PRECISION,
  p_multiplier INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_item public.items%ROWTYPE;
  v_priv public.item_private_locations%ROWTYPE;
  v_seller_lat DOUBLE PRECISION;
  v_seller_lng DOUBLE PRECISION;
  v_earth_km CONSTANT DOUBLE PRECISION := 6371.0;
  v_dlat DOUBLE PRECISION;
  v_dlng DOUBLE PRECISION;
  v_a DOUBLE PRECISION;
  v_c DOUBLE PRECISION;
  v_distance_km NUMERIC(8, 1);
  v_rate NUMERIC(6, 2);
  v_tier_label TEXT;
  v_raw_fee NUMERIC(10, 2);
  v_min_applied BOOLEAN := FALSE;
  v_mult INTEGER := CASE WHEN COALESCE(p_multiplier, 1) >= 2 THEN 2 ELSE 1 END;
  v_fee NUMERIC(10, 2);
BEGIN
  SELECT * INTO v_item FROM public.items WHERE id = p_item_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Item not found');
  END IF;

  IF NOT (COALESCE(v_item.allows_delivery, TRUE) AND COALESCE(v_item.delivery_available, TRUE)) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'delivery_available', false,
      'error', 'Door-to-door delivery is not available for this listing.'
    );
  END IF;

  IF p_renter_lat IS NULL OR p_renter_lng IS NULL
     OR p_renter_lat NOT BETWEEN -90 AND 90
     OR p_renter_lng NOT BETWEEN -180 AND 180 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Valid delivery coordinates are required.');
  END IF;

  -- Prefer exact coordinates stored in private table; fallback to item approx/legacy coords
  SELECT * INTO v_priv FROM public.item_private_locations WHERE item_id = p_item_id;
  v_seller_lat := COALESCE(v_priv.exact_lat, v_item.approx_lat, v_item.latitude, 33.5883);
  v_seller_lng := COALESCE(v_priv.exact_lng, v_item.approx_lng, v_item.longitude, -7.6324);

  v_dlat := RADIANS(p_renter_lat - v_seller_lat);
  v_dlng := RADIANS(p_renter_lng - v_seller_lng);
  v_a := POWER(SIN(v_dlat / 2.0), 2)
       + COS(RADIANS(v_seller_lat))
       * COS(RADIANS(p_renter_lat))
       * POWER(SIN(v_dlng / 2.0), 2);
  v_c := 2.0 * ATAN2(SQRT(v_a), SQRT(GREATEST(0.0, 1.0 - v_a)));

  v_distance_km := ROUND((v_earth_km * v_c * 1.25)::NUMERIC, 1);

  IF v_distance_km > 50.0 THEN
    RETURN jsonb_build_object(
      'ok', true,
      'max_exceeded', true,
      'distance_km', v_distance_km,
      'rate_per_km', 3,
      'tier_label', '> 50 km',
      'delivery_fee', 0,
      'multiplier', v_mult,
      'approximate_zone', TRIM(BOTH ' •' FROM COALESCE(v_item.city, 'Casablanca') || ' • ' || COALESCE(v_item.neighborhood, '')),
      'message', 'Outside 50 km local delivery zone — choose self-pickup or contact owner.'
    );
  END IF;

  IF v_distance_km <= 10.0 THEN
    v_rate := 2.00;
    v_tier_label := '≤ 10 km Rate: 2 MAD/km';
  ELSE
    v_rate := 3.00;
    v_tier_label := '> 10 km Rate: 3 MAD/km';
  END IF;

  v_raw_fee := ROUND((v_distance_km * v_rate * v_mult)::NUMERIC, 2);
  IF v_raw_fee < 10.00 THEN
    v_fee := 10.00;
    v_min_applied := TRUE;
  ELSE
    v_fee := ROUND(v_raw_fee);
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'max_exceeded', false,
    'distance_km', v_distance_km,
    'rate_per_km', v_rate,
    'tier_label', v_tier_label,
    'multiplier', v_mult,
    'min_fee_applied', v_min_applied,
    'delivery_fee', v_fee,
    'approximate_zone', TRIM(BOTH ' •' FROM COALESCE(v_item.city, 'Casablanca') || ' • ' || COALESCE(v_item.neighborhood, ''))
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.calculate_delivery_quote(UUID, DOUBLE PRECISION, DOUBLE PRECISION, INTEGER) TO anon, authenticated;

-- Reveal private pickup notes & exact coordinates ONLY to confirmed booking participants
CREATE OR REPLACE FUNCTION public.get_confirmed_booking_pickup_details(p_booking_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_booking public.bookings%ROWTYPE;
  v_priv public.item_private_locations%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking not found');
  END IF;

  IF v_uid NOT IN (v_booking.renter_id, v_booking.owner_id) AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'code', 403, 'error', '403 Forbidden');
  END IF;

  IF v_booking.status NOT IN ('confirmed', 'handover_verified', 'active', 'return_verified', 'completed') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Exact pickup location unlocks after booking confirmation.');
  END IF;

  SELECT * INTO v_priv FROM public.item_private_locations WHERE item_id = v_booking.item_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', true, 'exact_lat', NULL, 'exact_lng', NULL, 'private_pickup_notes', '');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'exact_lat', v_priv.exact_lat,
    'exact_lng', v_priv.exact_lng,
    'private_pickup_notes', v_priv.private_pickup_notes
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_confirmed_booking_pickup_details(UUID) TO authenticated;

-- ============================================================================
-- 5. ATOMIC & IDEMPOTENT publish_item_listing RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.publish_item_listing(
  p_item_id UUID DEFAULT NULL,
  p_idempotency_key UUID DEFAULT NULL,
  p_title TEXT DEFAULT '',
  p_description TEXT DEFAULT '',
  p_category TEXT DEFAULT 'Photography & Tech',
  p_condition TEXT DEFAULT 'Mint',
  p_retail_value_mad NUMERIC DEFAULT 0,
  p_daily_price_mad NUMERIC DEFAULT 0,
  p_weekend_price_mad NUMERIC DEFAULT 0,
  p_deposit_mad NUMERIC DEFAULT 0,
  p_quality_score INTEGER DEFAULT 95,
  p_last_minute_discount_pct INTEGER DEFAULT 0,
  p_resell_enabled BOOLEAN DEFAULT FALSE,
  p_resell_price_mad NUMERIC DEFAULT NULL,
  p_photos JSONB DEFAULT '[]'::jsonb,
  p_city TEXT DEFAULT 'Casablanca',
  p_city_id TEXT DEFAULT 'casablanca',
  p_neighborhood TEXT DEFAULT 'Maarif',
  p_neighborhood_id TEXT DEFAULT 'maarif',
  p_exact_lat DOUBLE PRECISION DEFAULT 33.5844,
  p_exact_lng DOUBLE PRECISION DEFAULT -7.6327,
  p_private_pickup_notes TEXT DEFAULT '',
  p_allows_delivery BOOLEAN DEFAULT TRUE,
  p_allows_pickup BOOLEAN DEFAULT TRUE,
  p_instant_booking BOOLEAN DEFAULT TRUE,
  p_min_notice_hours INTEGER DEFAULT 2,
  p_min_rental_days INTEGER DEFAULT 1,
  p_blocked_ranges JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_existing public.items%ROWTYPE;
  v_is_admin BOOLEAN := FALSE;
  v_is_kyc_verified BOOLEAN := FALSE;
  v_has_open_report BOOLEAN := FALSE;
  v_target_status TEXT;
  v_bearing DOUBLE PRECISION;
  v_dist_deg DOUBLE PRECISION;
  v_approx_lat DOUBLE PRECISION;
  v_approx_lng DOUBLE PRECISION;
  v_range JSONB;
  v_r_start DATE;
  v_r_end DATE;
  v_d DATE;
  v_blocked_dates_json JSONB := '[]'::jsonb;
  v_blocked_arr TEXT[] := ARRAY[]::TEXT[];
  v_result_item public.items%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 401, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Profile not found');
  END IF;

  IF COALESCE(v_profile.account_status, 'active') = 'suspended' THEN
    RETURN jsonb_build_object('ok', false, 'code', 403, 'error', 'Your account is suspended and cannot publish listings.');
  END IF;

  v_is_admin := (v_profile.role = 'admin');
  v_is_kyc_verified := (COALESCE(v_profile.kyc_status, 'unverified') IN ('approved', 'verified') OR COALESCE(v_profile.verified_owner, FALSE));

  -- 1. Idempotency Guard for Create Flow
  IF p_item_id IS NULL AND p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.items
    WHERE owner_id = v_uid AND idempotency_key = p_idempotency_key
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'ok', true,
        'idempotent_replay', true,
        'requires_kyc', (v_existing.status = 'pending_verification'),
        'item', to_jsonb(v_existing)
      );
    END IF;
  END IF;

  -- 2. Server-Side Input & Geographic Validation
  IF length(trim(COALESCE(p_title, ''))) < 2 THEN
    RETURN jsonb_build_object('ok', false, 'step', 1, 'error', 'Item title is required.');
  END IF;

  IF COALESCE(p_daily_price_mad, 0) < 10 OR COALESCE(p_retail_value_mad, 0) < 50 THEN
    RETURN jsonb_build_object('ok', false, 'step', 2, 'error', 'Daily price must be at least 10 MAD and retail value at least 50 MAD.');
  END IF;

  IF COALESCE(p_resell_enabled, FALSE) AND COALESCE(p_resell_price_mad, 0) <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'step', 2, 'error', 'Enter a valid LOOPA Resell buyout price.');
  END IF;

  IF NOT (COALESCE(p_allows_delivery, FALSE) OR COALESCE(p_allows_pickup, FALSE)) THEN
    RETURN jsonb_build_object('ok', false, 'step', 3, 'error', 'Select at least one handover method (Delivery or Self-Pickup).');
  END IF;

  IF p_exact_lat IS NULL OR p_exact_lng IS NULL
     OR p_exact_lat NOT BETWEEN 21.0 AND 36.0
     OR p_exact_lng NOT BETWEEN -17.1 AND -0.9 THEN
    RETURN jsonb_build_object('ok', false, 'step', 3, 'error', 'Pin location must fall within Morocco geographic bounds.');
  END IF;

  IF COALESCE(p_min_notice_hours, 2) NOT IN (2, 24, 48) THEN
    RETURN jsonb_build_object('ok', false, 'step', 3, 'error', 'Invalid minimum advance notice value.');
  END IF;

  IF COALESCE(p_min_rental_days, 1) NOT BETWEEN 1 AND 30 THEN
    RETURN jsonb_build_object('ok', false, 'step', 3, 'error', 'Minimum rental days must be between 1 and 30.');
  END IF;

  -- 3. Validate & Expand Blocked Date Ranges (max 60 ranges, no past start dates)
  IF p_blocked_ranges IS NOT NULL AND jsonb_typeof(p_blocked_ranges) = 'array' THEN
    IF jsonb_array_length(p_blocked_ranges) > 60 THEN
      RETURN jsonb_build_object('ok', false, 'step', 3, 'error', 'Too many blocked date ranges (maximum 60 ranges).');
    END IF;

    FOR v_range IN SELECT * FROM jsonb_array_elements(p_blocked_ranges)
    LOOP
      BEGIN
        v_r_start := (v_range->>'start_date')::DATE;
        v_r_end := COALESCE((v_range->>'end_date')::DATE, v_r_start);
      EXCEPTION WHEN OTHERS THEN
        RETURN jsonb_build_object('ok', false, 'step', 3, 'error', 'Malformed blocked date format.');
      END;

      IF v_r_start < CURRENT_DATE THEN
        RETURN jsonb_build_object('ok', false, 'step', 3, 'error', 'Blocked dates cannot start in the past.');
      END IF;
      IF v_r_end < v_r_start THEN
        RETURN jsonb_build_object('ok', false, 'step', 3, 'error', 'Blocked range end date cannot precede start date.');
      END IF;
      IF (v_r_end - v_r_start) > 180 THEN
        RETURN jsonb_build_object('ok', false, 'step', 3, 'error', 'Single blocked range cannot exceed 180 days.');
      END IF;

      v_d := v_r_start;
      WHILE v_d <= v_r_end LOOP
        IF NOT (to_char(v_d, 'YYYY-MM-DD') = ANY(v_blocked_arr)) THEN
          v_blocked_arr := array_append(v_blocked_arr, to_char(v_d, 'YYYY-MM-DD'));
        END IF;
        v_d := v_d + 1;
      END LOOP;
    END LOOP;
  END IF;

  SELECT COALESCE(jsonb_agg(val ORDER BY val), '[]'::jsonb)
  INTO v_blocked_dates_json
  FROM unnest(v_blocked_arr) AS val;

  -- 4. Compute 300m-500m Privacy Jitter for Public Map Coordinates
  -- 0.0028 to 0.0045 degrees ~ 310m to 500m
  v_bearing := random() * 2.0 * PI();
  v_dist_deg := 0.0028 + random() * 0.0017;
  v_approx_lat := ROUND((p_exact_lat + COS(v_bearing) * v_dist_deg)::NUMERIC, 6);
  v_approx_lng := ROUND((p_exact_lng + SIN(v_bearing) * v_dist_deg)::NUMERIC, 6);

  -- 5. Determine Target Listing Status (Edit Moderation + High-Value KYC Safety Gate)
  IF p_item_id IS NOT NULL THEN
    SELECT * INTO v_existing FROM public.items WHERE id = p_item_id FOR UPDATE;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Listing not found');
    END IF;
    IF v_existing.owner_id <> v_uid AND NOT v_is_admin THEN
      RETURN jsonb_build_object('ok', false, 'code', 403, 'error', '403 Forbidden: Only the owner or Admin can update this listing.');
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.reports
      WHERE target_item_id = p_item_id AND status IN ('open', 'reviewing')
    ) INTO v_has_open_report;

    IF NOT v_is_admin AND (v_has_open_report OR v_existing.status IN ('reported', 'under_review', 'rejected', 'changes_requested', 'pending_review')) THEN
      v_target_status := 'pending_review';
    ELSIF NOT v_is_admin AND NOT v_is_kyc_verified AND (COALESCE(p_deposit_mad, 0) >= 1500 OR COALESCE(p_daily_price_mad, 0) >= 500) THEN
      v_target_status := 'pending_verification';
    ELSIF v_existing.status = 'maintenance' AND NOT v_is_admin THEN
      v_target_status := 'maintenance';
    ELSE
      v_target_status := 'available';
    END IF;

    UPDATE public.items
    SET
      title = trim(p_title),
      description = trim(COALESCE(p_description, '')),
      category = p_category,
      condition = p_condition,
      daily_price_mad = ROUND(p_daily_price_mad, 2),
      weekend_price_mad = ROUND(COALESCE(p_weekend_price_mad, p_daily_price_mad * 1.8), 2),
      retail_value_mad = ROUND(p_retail_value_mad, 2),
      deposit_mad = ROUND(COALESCE(p_deposit_mad, 0), 2),
      quality_score = LEAST(100, GREATEST(0, COALESCE(p_quality_score, 95))),
      city = trim(COALESCE(p_city, 'Casablanca')),
      city_id = trim(COALESCE(p_city_id, 'casablanca')),
      neighborhood = trim(COALESCE(p_neighborhood, 'Maarif')),
      neighborhood_id = trim(COALESCE(p_neighborhood_id, 'maarif')),
      latitude = v_approx_lat,
      longitude = v_approx_lng,
      approx_lat = v_approx_lat,
      approx_lng = v_approx_lng,
      photos = COALESCE(p_photos, '[]'::jsonb),
      delivery_available = COALESCE(p_allows_delivery, TRUE),
      allows_delivery = COALESCE(p_allows_delivery, TRUE),
      allows_pickup = COALESCE(p_allows_pickup, TRUE),
      instant_booking = COALESCE(p_instant_booking, TRUE),
      min_notice_hours = COALESCE(p_min_notice_hours, 2),
      min_rental_days = COALESCE(p_min_rental_days, 1),
      last_minute_discount_pct = LEAST(60, GREATEST(0, COALESCE(p_last_minute_discount_pct, 0))),
      blocked_dates = v_blocked_dates_json,
      resell_enabled = COALESCE(p_resell_enabled, FALSE),
      resell_price_mad = CASE WHEN COALESCE(p_resell_enabled, FALSE) THEN ROUND(p_resell_price_mad, 2) ELSE NULL END,
      status = v_target_status
    WHERE id = p_item_id
    RETURNING * INTO v_result_item;
  ELSE
    IF NOT v_is_admin AND NOT v_is_kyc_verified AND (COALESCE(p_deposit_mad, 0) >= 1500 OR COALESCE(p_daily_price_mad, 0) >= 500) THEN
      v_target_status := 'pending_verification';
    ELSE
      v_target_status := 'available';
    END IF;

    INSERT INTO public.items (
      owner_id, idempotency_key, title, description, category, condition,
      daily_price_mad, weekend_price_mad, retail_value_mad, deposit_mad, quality_score,
      city, city_id, neighborhood, neighborhood_id, latitude, longitude, approx_lat, approx_lng,
      photos, delivery_available, allows_delivery, allows_pickup, delivery_fee_mad,
      instant_booking, min_notice_hours, min_rental_days, last_minute_discount_pct,
      blocked_dates, resell_enabled, resell_price_mad, status
    )
    VALUES (
      v_uid, p_idempotency_key, trim(p_title), trim(COALESCE(p_description, '')), p_category, p_condition,
      ROUND(p_daily_price_mad, 2), ROUND(COALESCE(p_weekend_price_mad, p_daily_price_mad * 1.8), 2), ROUND(p_retail_value_mad, 2), ROUND(COALESCE(p_deposit_mad, 0), 2),
      LEAST(100, GREATEST(0, COALESCE(p_quality_score, 95))),
      trim(COALESCE(p_city, 'Casablanca')), trim(COALESCE(p_city_id, 'casablanca')),
      trim(COALESCE(p_neighborhood, 'Maarif')), trim(COALESCE(p_neighborhood_id, 'maarif')),
      v_approx_lat, v_approx_lng, v_approx_lat, v_approx_lng,
      COALESCE(p_photos, '[]'::jsonb), COALESCE(p_allows_delivery, TRUE), COALESCE(p_allows_delivery, TRUE), COALESCE(p_allows_pickup, TRUE), 15.00,
      COALESCE(p_instant_booking, TRUE), COALESCE(p_min_notice_hours, 2), COALESCE(p_min_rental_days, 1),
      LEAST(60, GREATEST(0, COALESCE(p_last_minute_discount_pct, 0))),
      v_blocked_dates_json, COALESCE(p_resell_enabled, FALSE),
      CASE WHEN COALESCE(p_resell_enabled, FALSE) THEN ROUND(p_resell_price_mad, 2) ELSE NULL END,
      v_target_status
    )
    RETURNING * INTO v_result_item;
  END IF;

  -- 6. Store Exact Private Coordinates & Notes in Strictly Protected Table
  INSERT INTO public.item_private_locations (item_id, owner_id, exact_lat, exact_lng, private_pickup_notes)
  VALUES (
    v_result_item.id,
    v_result_item.owner_id,
    p_exact_lat,
    p_exact_lng,
    left(trim(COALESCE(p_private_pickup_notes, '')), 500)
  )
  ON CONFLICT (item_id) DO UPDATE SET
    exact_lat = EXCLUDED.exact_lat,
    exact_lng = EXCLUDED.exact_lng,
    private_pickup_notes = EXCLUDED.private_pickup_notes,
    updated_at = NOW();

  -- 7. Sync Normalized item_blocked_dates Atomically
  DELETE FROM public.item_blocked_dates
  WHERE item_id = v_result_item.id AND source = 'owner_block';

  IF COALESCE(array_length(v_blocked_arr, 1), 0) > 0 THEN
    INSERT INTO public.item_blocked_dates (item_id, blocked_date, source, reason)
    SELECT v_result_item.id, d::DATE, 'owner_block', 'Blocked by owner'
    FROM unnest(v_blocked_arr) AS d
    ON CONFLICT (item_id, blocked_date) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'idempotent_replay', false,
    'requires_kyc', (v_result_item.status = 'pending_verification'),
    'needs_admin_review', (v_result_item.status = 'pending_review'),
    'item', to_jsonb(v_result_item)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.publish_item_listing(
  UUID, UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, NUMERIC,
  INTEGER, INTEGER, BOOLEAN, NUMERIC, JSONB, TEXT, TEXT, TEXT, TEXT,
  DOUBLE PRECISION, DOUBLE PRECISION, TEXT, BOOLEAN, BOOLEAN, BOOLEAN,
  INTEGER, INTEGER, JSONB
) TO authenticated;

NOTIFY pgrst, 'reload schema';

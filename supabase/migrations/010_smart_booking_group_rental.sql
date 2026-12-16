-- ============================================================================
-- LOOPA — Module 1, 2 & 3 Upgrade Migration
-- 1) Smart Calendar Availability + btree_gist Anti-Overlap Exclusion Constraint
-- 2) Server-Side Distance Delivery Quote RPC (Seller Coordinate Privacy)
-- 3) Secure Group Rental (Split Cost) Tables, Strict RLS & Atomic RPCs
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- ============================================================================
-- 1. BOOKINGS ENHANCEMENTS + ATOMIC ANTI-OVERLAP EXCLUSION CONSTRAINT
-- ============================================================================

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS hold_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivery_distance_km NUMERIC(8, 2),
  ADD COLUMN IF NOT EXISTS delivery_rate_per_km NUMERIC(6, 2),
  ADD COLUMN IF NOT EXISTS delivery_multiplier INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS delivery_tier TEXT DEFAULT '';

ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_status_check CHECK (
    status IN (
      'pending',
      'pending_hold',
      'confirmed',
      'handover_verified',
      'active',
      'return_verified',
      'completed',
      'disputed',
      'cancelled'
    )
  );

-- Clean up any legacy overlapping non-cancelled test rows before applying GIST constraint
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT b2.id
    FROM public.bookings b1
    JOIN public.bookings b2
      ON b1.item_id = b2.item_id
     AND b1.id < b2.id
     AND b1.status IN ('pending', 'pending_hold', 'confirmed', 'handover_verified', 'active', 'return_verified', 'disputed')
     AND b2.status IN ('pending', 'pending_hold', 'confirmed', 'handover_verified', 'active', 'return_verified', 'disputed')
     AND daterange(b1.start_date, b1.end_date, '[]') && daterange(b2.start_date, b2.end_date, '[]')
  LOOP
    UPDATE public.bookings SET status = 'cancelled' WHERE id = r.id;
  END LOOP;
END $$;

ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_no_date_overlap;
ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_no_date_overlap
  EXCLUDE USING gist (
    item_id WITH =,
    daterange(start_date, end_date, '[]') WITH &&
  )
  WHERE (status IN ('pending', 'pending_hold', 'confirmed', 'handover_verified', 'active', 'return_verified', 'disputed'));

-- ============================================================================
-- 2. ITEM_BLOCKED_DATES TABLE (Normalized Owner-Blocked Dates)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.item_blocked_dates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  blocked_date DATE NOT NULL,
  reason TEXT NOT NULL DEFAULT 'Blocked by owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (item_id, blocked_date)
);

CREATE INDEX IF NOT EXISTS idx_item_blocked_dates_item_date
  ON public.item_blocked_dates (item_id, blocked_date);

ALTER TABLE public.item_blocked_dates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Blocked dates are readable by everyone" ON public.item_blocked_dates;
CREATE POLICY "Blocked dates are readable by everyone"
  ON public.item_blocked_dates FOR SELECT USING (true);

DROP POLICY IF EXISTS "Owners or admins can insert blocked dates" ON public.item_blocked_dates;
CREATE POLICY "Owners or admins can insert blocked dates"
  ON public.item_blocked_dates FOR INSERT
  WITH CHECK (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.items i WHERE i.id = item_id AND i.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Owners or admins can delete blocked dates" ON public.item_blocked_dates;
CREATE POLICY "Owners or admins can delete blocked dates"
  ON public.item_blocked_dates FOR DELETE
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.items i WHERE i.id = item_id AND i.owner_id = auth.uid()
    )
  );

-- Backfill existing JSONB items.blocked_dates into item_blocked_dates safely
INSERT INTO public.item_blocked_dates (item_id, blocked_date, reason)
SELECT
  i.id,
  (elem #>> '{}')::DATE,
  'Blocked by owner'
FROM public.items i
CROSS JOIN LATERAL jsonb_array_elements(COALESCE(i.blocked_dates, '[]'::jsonb)) AS elem
WHERE (elem #>> '{}') ~ '^\d{4}-\d{2}-\d{2}$'
ON CONFLICT (item_id, blocked_date) DO NOTHING;

-- ============================================================================
-- 3. GROUP RENTAL & NOTIFICATION TABLES + ENUMS
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'group_rental_status') THEN
    CREATE TYPE public.group_rental_status AS ENUM (
      'pending_invites',
      'awaiting_payments',
      'confirmed',
      'partial_declined',
      'cancelled',
      'expired'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'group_participant_status') THEN
    CREATE TYPE public.group_participant_status AS ENUM (
      'pending',
      'accepted',
      'declined',
      'paid',
      'refunded',
      'expired'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.group_rentals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  organizer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
  escrow_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (escrow_amount >= 0),
  max_members INTEGER NOT NULL DEFAULT 6 CHECK (max_members BETWEEN 2 AND 6),
  status public.group_rental_status NOT NULL DEFAULT 'pending_invites',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.group_rental_participants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_rental_id UUID NOT NULL REFERENCES public.group_rentals(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  invited_email TEXT NOT NULL,
  invite_token_hash TEXT NOT NULL UNIQUE,
  share_amount NUMERIC(12, 2) NOT NULL CHECK (share_amount >= 0),
  rental_share NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (rental_share >= 0),
  escrow_share NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (escrow_share >= 0),
  is_organizer BOOLEAN NOT NULL DEFAULT FALSE,
  status public.group_participant_status NOT NULL DEFAULT 'pending',
  decline_reason TEXT DEFAULT '',
  responded_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_group_participant_unique_email
  ON public.group_rental_participants (group_rental_id, lower(invited_email));

CREATE INDEX IF NOT EXISTS idx_group_participant_user
  ON public.group_rental_participants (user_id, status);

CREATE INDEX IF NOT EXISTS idx_group_rentals_organizer
  ON public.group_rentals (organizer_id, status, expires_at);

DROP TRIGGER IF EXISTS trg_group_rentals_updated ON public.group_rentals;
CREATE TRIGGER trg_group_rentals_updated
  BEFORE UPDATE ON public.group_rentals
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Extend notifications table cleanly while preserving existing body/link columns
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS message TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS action_url TEXT DEFAULT '/dashboard';

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
UPDATE public.notifications
SET type = 'info'
WHERE type IS NULL
   OR type NOT IN (
     'info',
     'booking',
     'kyc',
     'points',
     'dispute',
     'realtime',
     'edit_request',
     'review',
     'chat',
     'moderation',
     'message',
     'group_rental_invite',
     'group_rental_update',
     'group_rental_declined',
     'group_rental_confirmed',
     'group_rental_expired',
     'group_rental_refund'
   );
ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check CHECK (
    type IN (
      'info',
      'booking',
      'kyc',
      'points',
      'dispute',
      'realtime',
      'edit_request',
      'review',
      'chat',
      'moderation',
      'message',
      'group_rental_invite',
      'group_rental_update',
      'group_rental_declined',
      'group_rental_confirmed',
      'group_rental_expired',
      'group_rental_refund'
    )
  );

-- Extend transactions types for group split refunds
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_type_check;
ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_type_check CHECK (
    type IN (
      'rental_payment',
      'payout',
      'deposit_hold',
      'deposit_refund',
      'points_convert',
      'commission',
      'subscription',
      'resell',
      'wallet_topup',
      'group_refund'
    )
  );

-- ============================================================================
-- 4. STRICT ROW LEVEL SECURITY (RLS) FOR GROUP RENTALS
-- ============================================================================

ALTER TABLE public.group_rentals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_rental_participants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Group rentals readable by organizer, participant, or admin" ON public.group_rentals;
CREATE POLICY "Group rentals readable by organizer, participant, or admin"
  ON public.group_rentals FOR SELECT
  USING (
    public.is_admin()
    OR organizer_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.group_rental_participants p
      WHERE p.group_rental_id = group_rentals.id
        AND (
          p.user_id = auth.uid()
          OR lower(p.invited_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        )
    )
  );

-- Deny direct client writes to group_rentals (all mutations must go through SECURITY DEFINER RPCs)
DROP POLICY IF EXISTS "No direct client insert on group_rentals" ON public.group_rentals;
CREATE POLICY "No direct client insert on group_rentals"
  ON public.group_rentals FOR INSERT WITH CHECK (false);
DROP POLICY IF EXISTS "No direct client update on group_rentals" ON public.group_rentals;
CREATE POLICY "No direct client update on group_rentals"
  ON public.group_rentals FOR UPDATE USING (false);
DROP POLICY IF EXISTS "No direct client delete on group_rentals" ON public.group_rentals;
CREATE POLICY "No direct client delete on group_rentals"
  ON public.group_rentals FOR DELETE USING (false);

DROP POLICY IF EXISTS "Participants readable by organizer, self, or admin" ON public.group_rental_participants;
CREATE POLICY "Participants readable by organizer, self, or admin"
  ON public.group_rental_participants FOR SELECT
  USING (
    public.is_admin()
    OR user_id = auth.uid()
    OR lower(invited_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    OR EXISTS (
      SELECT 1
      FROM public.group_rentals g
      WHERE g.id = group_rental_participants.group_rental_id
        AND g.organizer_id = auth.uid()
    )
  );

-- Direct INSERT/UPDATE/DELETE on group_rental_participants by clients is strictly DENIED
DROP POLICY IF EXISTS "No direct client insert on group_rental_participants" ON public.group_rental_participants;
CREATE POLICY "No direct client insert on group_rental_participants"
  ON public.group_rental_participants FOR INSERT WITH CHECK (false);
DROP POLICY IF EXISTS "No direct client update on group_rental_participants" ON public.group_rental_participants;
CREATE POLICY "No direct client update on group_rental_participants"
  ON public.group_rental_participants FOR UPDATE USING (false);
DROP POLICY IF EXISTS "No direct client delete on group_rental_participants" ON public.group_rental_participants;
CREATE POLICY "No direct client delete on group_rental_participants"
  ON public.group_rental_participants FOR DELETE USING (false);

REVOKE INSERT, UPDATE, DELETE ON public.group_rentals FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.group_rental_participants FROM anon, authenticated;
GRANT SELECT ON public.group_rentals, public.group_rental_participants TO authenticated;
GRANT SELECT ON public.item_blocked_dates TO anon, authenticated;
GRANT INSERT, DELETE ON public.item_blocked_dates TO authenticated;

-- ============================================================================
-- 5. PRIVACY-SAFE AVAILABILITY & DELIVERY QUOTE RPCS
-- ============================================================================

-- Return active booked dates (ignoring expired pending_hold rows) + owner-blocked dates
DROP FUNCTION IF EXISTS public.get_item_booked_dates(UUID);
CREATE OR REPLACE FUNCTION public.get_item_booked_dates(p_item_id UUID)
RETURNS TABLE (
  start_date DATE,
  end_date DATE,
  status TEXT,
  source TEXT,
  reason TEXT
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    b.start_date,
    b.end_date,
    b.status,
    'booking'::TEXT AS source,
    'Booked'::TEXT AS reason
  FROM public.bookings b
  WHERE b.item_id = p_item_id
    AND (
      b.status IN ('pending', 'confirmed', 'handover_verified', 'active', 'return_verified', 'disputed')
      OR (b.status = 'pending_hold' AND (b.hold_expires_at IS NULL OR b.hold_expires_at > NOW()))
    )
  UNION ALL
  SELECT
    d.blocked_date AS start_date,
    d.blocked_date AS end_date,
    'blocked'::TEXT AS status,
    'owner_block'::TEXT AS source,
    COALESCE(NULLIF(d.reason, ''), 'Blocked by owner') AS reason
  FROM public.item_blocked_dates d
  WHERE d.item_id = p_item_id;
$$;

GRANT EXECUTE ON FUNCTION public.get_item_booked_dates(UUID) TO anon, authenticated;

-- Server-side Haversine * 1.25 distance & delivery pricing helper (never exposes seller lat/lng)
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

  IF NOT COALESCE(v_item.delivery_available, TRUE) THEN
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

  v_dlat := RADIANS(p_renter_lat - COALESCE(v_item.latitude, 33.5883));
  v_dlng := RADIANS(p_renter_lng - COALESCE(v_item.longitude, -7.6324));
  v_a := POWER(SIN(v_dlat / 2.0), 2)
       + COS(RADIANS(COALESCE(v_item.latitude, 33.5883)))
       * COS(RADIANS(p_renter_lat))
       * POWER(SIN(v_dlng / 2.0), 2);
  v_c := 2.0 * ATAN2(SQRT(v_a), SQRT(GREATEST(0.0, 1.0 - v_a)));

  -- Urban road factor (1.25x Haversine), rounded to 1 decimal place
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

-- ============================================================================
-- 6. EXPIRY & REFUND ENGINE (Atomic Cleanup for Stale Holds)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.expire_stale_group_rentals()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_group RECORD;
  v_part RECORD;
  v_expired_count INTEGER := 0;
  v_refunded_total NUMERIC(12, 2) := 0;
BEGIN
  FOR v_group IN
    SELECT g.*, b.booking_code, i.title AS item_title
    FROM public.group_rentals g
    JOIN public.bookings b ON b.id = g.booking_id
    JOIN public.items i ON i.id = b.item_id
    WHERE g.status IN ('pending_invites', 'awaiting_payments', 'partial_declined')
      AND g.expires_at <= NOW()
    FOR UPDATE OF g
  LOOP
    v_expired_count := v_expired_count + 1;

    -- Refund every participant who already paid
    FOR v_part IN
      SELECT *
      FROM public.group_rental_participants
      WHERE group_rental_id = v_group.id
        AND status = 'paid'
        AND user_id IS NOT NULL
      FOR UPDATE
    LOOP
      UPDATE public.profiles
      SET wallet_balance_mad = ROUND(wallet_balance_mad + v_part.share_amount, 2)
      WHERE id = v_part.user_id;

      INSERT INTO public.transactions (user_id, booking_id, type, amount_mad, points_delta, description, status)
      VALUES (
        v_part.user_id,
        v_group.booking_id,
        'group_refund',
        v_part.share_amount,
        0,
        format('Auto-refund for expired Group Rental %s (%s)', v_group.booking_code, v_group.item_title),
        'refunded'
      );

      UPDATE public.group_rental_participants
      SET status = 'refunded'
      WHERE id = v_part.id;

      INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
      VALUES (
        v_part.user_id,
        format('Group Rental %s Expired — Refunded', v_group.booking_code),
        format('%s MAD has been refunded to your LOOPA Wallet because the group hold expired.', v_part.share_amount),
        format('%s MAD has been refunded to your LOOPA Wallet because the group hold expired.', v_part.share_amount),
        'group_rental_expired',
        '/dashboard?tab=wallet',
        '/dashboard?tab=wallet',
        jsonb_build_object('group_rental_id', v_group.id, 'booking_id', v_group.booking_id, 'refunded_mad', v_part.share_amount)
      );

      v_refunded_total := v_refunded_total + v_part.share_amount;
    END LOOP;

    UPDATE public.group_rental_participants
    SET status = 'expired'
    WHERE group_rental_id = v_group.id
      AND status IN ('pending', 'accepted');

    UPDATE public.group_rentals
    SET status = 'expired'
    WHERE id = v_group.id;

    UPDATE public.bookings
    SET status = 'cancelled'
    WHERE id = v_group.booking_id
      AND status = 'pending_hold';
  END LOOP;

  -- Also cancel any orphaned pending_hold bookings past hold_expires_at
  UPDATE public.bookings
  SET status = 'cancelled'
  WHERE status = 'pending_hold'
    AND hold_expires_at IS NOT NULL
    AND hold_expires_at <= NOW();

  RETURN jsonb_build_object('ok', true, 'expired_groups', v_expired_count, 'refunded_mad', v_refunded_total);
END;
$$;

GRANT EXECUTE ON FUNCTION public.expire_stale_group_rentals() TO authenticated;

-- ============================================================================
-- 7. ATOMIC GROUP BOOKING CREATION RPC (ZERO CLIENT PRICE TRUST)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_group_booking(
  p_item_id UUID,
  p_start_date DATE,
  p_end_date DATE,
  p_delivery_requested BOOLEAN DEFAULT FALSE,
  p_renter_lat DOUBLE PRECISION DEFAULT NULL,
  p_renter_lng DOUBLE PRECISION DEFAULT NULL,
  p_delivery_multiplier INTEGER DEFAULT 1,
  p_invited_emails TEXT[] DEFAULT ARRAY[]::TEXT[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_organizer public.profiles%ROWTYPE;
  v_item public.items%ROWTYPE;
  v_days INTEGER;
  v_base NUMERIC(12, 2);
  v_discount NUMERIC(12, 2);
  v_after_discount NUMERIC(12, 2);
  v_commission NUMERIC(12, 2);
  v_delivery_quote JSONB;
  v_delivery_fee NUMERIC(12, 2) := 0;
  v_delivery_km NUMERIC(8, 2) := NULL;
  v_delivery_rate NUMERIC(6, 2) := NULL;
  v_delivery_tier TEXT := '';
  v_escrow NUMERIC(12, 2);
  v_total NUMERIC(12, 2);
  v_points INTEGER;
  v_clean_emails TEXT[] := ARRAY[]::TEXT[];
  v_email TEXT;
  v_recent_invites INTEGER := 0;
  v_member_count INTEGER;
  v_rental_pool NUMERIC(12, 2);
  v_base_rental_share NUMERIC(12, 2);
  v_base_escrow_share NUMERIC(12, 2);
  v_org_rental_share NUMERIC(12, 2);
  v_org_escrow_share NUMERIC(12, 2);
  v_org_share NUMERIC(12, 2);
  v_member_share NUMERIC(12, 2);
  v_booking_id UUID;
  v_group_id UUID;
  v_booking_code TEXT;
  v_handover_otp TEXT;
  v_return_otp TEXT;
  v_expires_at TIMESTAMPTZ;
  v_raw_token TEXT;
  v_token_hash TEXT;
  v_invitee_uid UUID;
  v_invites_out JSONB := '[]'::jsonb;
  v_members_json JSONB := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  -- Expire stale holds first so freed dates are immediately bookable
  PERFORM public.expire_stale_group_rentals();

  SELECT * INTO v_organizer FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Profile not found');
  END IF;

  SELECT * INTO v_item FROM public.items WHERE id = p_item_id FOR UPDATE;
  IF NOT FOUND OR v_item.status <> 'available' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Item is not available for booking');
  END IF;

  IF v_item.owner_id = v_uid THEN
    RETURN jsonb_build_object('ok', false, 'error', 'You cannot book your own listing');
  END IF;

  IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date < p_start_date THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid booking date range');
  END IF;

  IF p_start_date < CURRENT_DATE THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Start date cannot be in the past');
  END IF;

  -- Validate & deduplicate invited emails (reject self-invite & invalid format)
  FOREACH v_email IN ARRAY COALESCE(p_invited_emails, ARRAY[]::TEXT[])
  LOOP
    v_email := lower(trim(COALESCE(v_email, '')));
    IF v_email = '' THEN
      CONTINUE;
    END IF;
    IF v_email !~ '^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$' THEN
      RETURN jsonb_build_object('ok', false, 'error', format('Invalid email address: %s', v_email));
    END IF;
    IF v_email = lower(trim(v_organizer.email)) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'You cannot invite your own email address');
    END IF;
    IF NOT (v_email = ANY(v_clean_emails)) THEN
      v_clean_emails := array_append(v_clean_emails, v_email);
    END IF;
  END LOOP;

  IF COALESCE(array_length(v_clean_emails, 1), 0) < 1 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invite at least 1 friend to create a Group Rental');
  END IF;

  v_member_count := 1 + array_length(v_clean_emails, 1);
  IF v_member_count > 6 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Maximum 6 total participants allowed per Group Rental');
  END IF;

  -- Rate limit: max 10 invite dispatches per user per hour
  SELECT COUNT(*) INTO v_recent_invites
  FROM public.group_rental_participants p
  JOIN public.group_rentals g ON g.id = p.group_rental_id
  WHERE g.organizer_id = v_uid
    AND p.is_organizer = FALSE
    AND p.created_at >= NOW() - INTERVAL '1 hour';

  IF v_recent_invites + array_length(v_clean_emails, 1) > 10 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Rate limit reached: max 10 group invitations per hour.');
  END IF;

  -- Check overlap with owner-blocked dates (both JSONB and item_blocked_dates)
  IF EXISTS (
    SELECT 1 FROM public.item_blocked_dates d
    WHERE d.item_id = p_item_id
      AND d.blocked_date BETWEEN p_start_date AND p_end_date
  ) OR EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(COALESCE(v_item.blocked_dates, '[]'::jsonb)) AS bd(val)
    WHERE bd.val ~ '^\d{4}-\d{2}-\d{2}$'
      AND bd.val::DATE BETWEEN p_start_date AND p_end_date
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Selected dates include dates blocked by the owner');
  END IF;

  -- Check overlap with active bookings / active holds
  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.item_id = p_item_id
      AND b.status IN ('pending', 'pending_hold', 'confirmed', 'handover_verified', 'active', 'return_verified', 'disputed')
      AND daterange(b.start_date, b.end_date, '[]') && daterange(p_start_date, p_end_date, '[]')
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Selected dates overlap with an existing booking or hold');
  END IF;

  -- 100% Server-Side Pricing Computation (never trust client figures)
  v_days := (p_end_date - p_start_date) + 1;
  v_base := ROUND((v_item.daily_price_mad * v_days)::NUMERIC, 2);
  v_discount := ROUND((v_base * (COALESCE(v_item.last_minute_discount_pct, 0) / 100.0))::NUMERIC, 2);
  v_after_discount := GREATEST(0, v_base - v_discount);
  v_commission := ROUND((v_after_discount * 0.15)::NUMERIC, 2);
  v_escrow := ROUND(COALESCE(v_item.deposit_mad, 0)::NUMERIC, 2);

  -- High-value item guardrail: require CIN verification for organizer when escrow >= 1000 MAD
  IF v_escrow >= 1000 AND COALESCE(v_organizer.kyc_status, 'unverified') NOT IN ('approved', 'verified') AND NOT COALESCE(v_organizer.verified_owner, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'High-value gear (deposit >= 1,000 MAD) requires CIN verification first. Complete verification on /verify.'
    );
  END IF;

  IF p_delivery_requested THEN
    IF COALESCE(v_organizer.membership_tier, 'none') <> 'none' THEN
      v_delivery_fee := 0;
      v_delivery_tier := 'Membership Free Delivery';
    ELSE
      v_delivery_quote := public.calculate_delivery_quote(p_item_id, p_renter_lat, p_renter_lng, p_delivery_multiplier);
      IF NOT COALESCE((v_delivery_quote->>'ok')::BOOLEAN, FALSE) THEN
        RETURN jsonb_build_object('ok', false, 'error', COALESCE(v_delivery_quote->>'error', 'Unable to calculate delivery fee'));
      END IF;
      IF COALESCE((v_delivery_quote->>'max_exceeded')::BOOLEAN, FALSE) THEN
        RETURN jsonb_build_object('ok', false, 'error', v_delivery_quote->>'message');
      END IF;
      v_delivery_fee := COALESCE((v_delivery_quote->>'delivery_fee')::NUMERIC, 0);
      v_delivery_km := (v_delivery_quote->>'distance_km')::NUMERIC;
      v_delivery_rate := (v_delivery_quote->>'rate_per_km')::NUMERIC;
      v_delivery_tier := COALESCE(v_delivery_quote->>'tier_label', '');
    END IF;
  END IF;

  v_rental_pool := ROUND((v_after_discount + v_delivery_fee)::NUMERIC, 2);
  v_total := ROUND((v_rental_pool + v_escrow)::NUMERIC, 2);
  v_points := GREATEST(40, ROUND((v_after_discount * 0.8)::NUMERIC)::INTEGER);

  -- Split evenly down to 0.01 MAD; assign rounding remainder to Organizer so SUM(shares) === total_amount
  v_base_rental_share := FLOOR((v_rental_pool / v_member_count) * 100.0) / 100.0;
  v_base_escrow_share := FLOOR((v_escrow / v_member_count) * 100.0) / 100.0;
  v_member_share := ROUND((v_base_rental_share + v_base_escrow_share)::NUMERIC, 2);

  v_org_rental_share := ROUND((v_rental_pool - (v_base_rental_share * (v_member_count - 1)))::NUMERIC, 2);
  v_org_escrow_share := ROUND((v_escrow - (v_base_escrow_share * (v_member_count - 1)))::NUMERIC, 2);
  v_org_share := ROUND((v_total - (v_member_share * (v_member_count - 1)))::NUMERIC, 2);

  IF v_organizer.wallet_balance_mad < v_org_share THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', format('Insufficient Wallet Solde for your organizer share (%s MAD).', v_org_share)
    );
  END IF;

  -- Deduct organizer share immediately and hold booking slot
  UPDATE public.profiles
  SET wallet_balance_mad = ROUND(wallet_balance_mad - v_org_share, 2)
  WHERE id = v_uid;

  v_expires_at := LEAST(
    NOW() + INTERVAL '24 hours',
    (p_start_date::TIMESTAMP AT TIME ZONE 'UTC') + INTERVAL '22 hours'
  );
  IF v_expires_at <= NOW() + INTERVAL '30 minutes' THEN
    v_expires_at := NOW() + INTERVAL '4 hours';
  END IF;

  v_booking_code := 'LP-' || upper(substr(replace(uuid_generate_v4()::TEXT, '-', ''), 1, 6));
  v_handover_otp := lpad((floor(random() * 9000 + 1000))::INTEGER::TEXT, 4, '0');
  v_return_otp := lpad((floor(random() * 9000 + 1000))::INTEGER::TEXT, 4, '0');

  v_members_json := jsonb_build_array(
    jsonb_build_object('label', COALESCE(NULLIF(v_organizer.full_name, ''), v_organizer.email), 'share_mad', v_org_share, 'status', 'paid', 'is_organizer', true)
  );
  FOREACH v_email IN ARRAY v_clean_emails LOOP
    v_members_json := v_members_json || jsonb_build_array(
      jsonb_build_object('label', v_email, 'share_mad', v_member_share, 'status', 'pending', 'is_organizer', false)
    );
  END LOOP;

  INSERT INTO public.bookings (
    booking_code, item_id, renter_id, owner_id, start_date, end_date, days_count,
    base_amount_mad, discount_mad, delivery_requested, delivery_fee_mad,
    delivery_distance_km, delivery_rate_per_km, delivery_multiplier, delivery_tier,
    platform_commission_mad, deposit_mad, total_paid_mad, points_earned,
    status, hold_expires_at, handover_otp, return_otp, is_group_rental, group_members
  )
  VALUES (
    v_booking_code, p_item_id, v_uid, v_item.owner_id, p_start_date, p_end_date, v_days,
    v_base, v_discount, p_delivery_requested, v_delivery_fee,
    v_delivery_km, v_delivery_rate, CASE WHEN p_delivery_multiplier >= 2 THEN 2 ELSE 1 END, v_delivery_tier,
    v_commission, v_escrow, v_total, v_points,
    'pending_hold', v_expires_at, v_handover_otp, v_return_otp, TRUE, v_members_json
  )
  RETURNING id INTO v_booking_id;

  INSERT INTO public.transactions (user_id, booking_id, type, amount_mad, points_delta, description, status)
  VALUES (
    v_uid,
    v_booking_id,
    'deposit_hold',
    -v_org_share,
    0,
    format('Group Rental organizer escrow hold for %s (%s)', v_item.title, v_booking_code),
    'held'
  );

  INSERT INTO public.group_rentals (
    booking_id, organizer_id, total_amount, escrow_amount, max_members, status, expires_at
  )
  VALUES (
    v_booking_id, v_uid, v_total, v_escrow, v_member_count, 'awaiting_payments', v_expires_at
  )
  RETURNING id INTO v_group_id;

  -- Organizer participant row
  v_raw_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');
  INSERT INTO public.group_rental_participants (
    group_rental_id, user_id, invited_email, invite_token_hash,
    share_amount, rental_share, escrow_share, is_organizer, status, responded_at, paid_at
  )
  VALUES (
    v_group_id, v_uid, lower(trim(v_organizer.email)), v_token_hash,
    v_org_share, v_org_rental_share, v_org_escrow_share, TRUE, 'paid', NOW(), NOW()
  );

  -- Invited friends rows (SHA-256 hash stored; neutral response prevents email enumeration)
  FOREACH v_email IN ARRAY v_clean_emails
  LOOP
    v_raw_token := encode(gen_random_bytes(32), 'hex');
    v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');

    SELECT id INTO v_invitee_uid
    FROM public.profiles
    WHERE lower(email) = v_email
    LIMIT 1;

    INSERT INTO public.group_rental_participants (
      group_rental_id, user_id, invited_email, invite_token_hash,
      share_amount, rental_share, escrow_share, is_organizer, status
    )
    VALUES (
      v_group_id, v_invitee_uid, v_email, v_token_hash,
      v_member_share, v_base_rental_share, v_base_escrow_share, FALSE, 'pending'
    );

    IF v_invitee_uid IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
      VALUES (
        v_invitee_uid,
        format('%s invited you to split "%s"', COALESCE(NULLIF(v_organizer.full_name, ''), 'A friend'), v_item.title),
        format('Your share is %s MAD (%s → %s). Respond before the hold expires.', v_member_share, p_start_date, p_end_date),
        format('Your share is %s MAD (%s → %s). Respond before the hold expires.', v_member_share, p_start_date, p_end_date),
        'group_rental_invite',
        format('/group-invite/%s', v_raw_token),
        format('/group-invite/%s', v_raw_token),
        jsonb_build_object(
          'group_rental_id', v_group_id,
          'booking_id', v_booking_id,
          'invite_token', v_raw_token,
          'share_amount', v_member_share,
          'item_title', v_item.title
        )
      );
    END IF;

    v_invites_out := v_invites_out || jsonb_build_array(
      jsonb_build_object(
        'email', v_email,
        'token', v_raw_token,
        'share_amount', v_member_share
      )
    );
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Invitations have been sent.',
    'booking_id', v_booking_id,
    'booking_code', v_booking_code,
    'group_rental_id', v_group_id,
    'total_amount', v_total,
    'organizer_share', v_org_share,
    'expires_at', v_expires_at,
    'invites', v_invites_out
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_group_booking(UUID, DATE, DATE, BOOLEAN, DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT[]) TO authenticated;

-- ============================================================================
-- 8. SECURE TOKEN LOOKUP & ACCEPT / DECLINE / RECOVERY RPCS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_group_invite_by_token(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_caller_email TEXT;
  v_token_hash TEXT;
  v_part public.group_rental_participants%ROWTYPE;
  v_group public.group_rentals%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
  v_item public.items%ROWTYPE;
  v_organizer public.profiles%ROWTYPE;
  v_owner public.profiles%ROWTYPE;
  v_participants JSONB := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 401, 'error', 'Sign in to view this Group Rental invitation.');
  END IF;

  IF p_token IS NULL OR length(trim(p_token)) < 16 THEN
    RETURN jsonb_build_object('ok', false, 'code', 404, 'error', 'Invalid invitation link.');
  END IF;

  SELECT lower(email) INTO v_caller_email FROM public.profiles WHERE id = v_uid;
  IF COALESCE(v_caller_email, '') = '' THEN
    v_caller_email := lower(COALESCE(auth.jwt() ->> 'email', ''));
  END IF;

  v_token_hash := encode(digest(trim(p_token), 'sha256'), 'hex');

  SELECT * INTO v_part
  FROM public.group_rental_participants
  WHERE invite_token_hash = v_token_hash;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 404, 'error', 'Invitation not found or expired.');
  END IF;

  SELECT * INTO v_group FROM public.group_rentals WHERE id = v_part.group_rental_id;
  SELECT * INTO v_booking FROM public.bookings WHERE id = v_group.booking_id;
  SELECT * INTO v_item FROM public.items WHERE id = v_booking.item_id;
  SELECT * INTO v_organizer FROM public.profiles WHERE id = v_group.organizer_id;
  SELECT * INTO v_owner FROM public.profiles WHERE id = v_item.owner_id;

  -- Strictly block forwarded links or unauthorized email access (403)
  IF v_part.user_id IS DISTINCT FROM v_uid
     AND lower(v_part.invited_email) <> v_caller_email
     AND v_group.organizer_id <> v_uid
     AND NOT public.is_admin() THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 403,
      'error', '403 Forbidden: Your verified account email does not match this invitation.'
    );
  END IF;

  -- Bind user_id on first authorized open if it was null
  IF v_part.user_id IS NULL AND lower(v_part.invited_email) = v_caller_email THEN
    UPDATE public.group_rental_participants SET user_id = v_uid WHERE id = v_part.id;
    v_part.user_id := v_uid;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'display_name', CASE
          WHEN p.is_organizer THEN COALESCE(NULLIF(pr.full_name, ''), 'Organizer')
          WHEN p.user_id = v_uid OR v_group.organizer_id = v_uid OR public.is_admin() THEN COALESCE(NULLIF(pr.full_name, ''), p.invited_email)
          ELSE split_part(p.invited_email, '@', 1) || '@***'
        END,
        'invited_email', CASE WHEN v_group.organizer_id = v_uid OR p.user_id = v_uid OR public.is_admin() THEN p.invited_email ELSE NULL END,
        'is_organizer', p.is_organizer,
        'share_amount', p.share_amount,
        'rental_share', p.rental_share,
        'escrow_share', p.escrow_share,
        'status', p.status,
        'decline_reason', p.decline_reason
      ) ORDER BY p.is_organizer DESC, p.created_at ASC
    ),
    '[]'::jsonb
  ) INTO v_participants
  FROM public.group_rental_participants p
  LEFT JOIN public.profiles pr ON pr.id = p.user_id
  WHERE p.group_rental_id = v_group.id;

  RETURN jsonb_build_object(
    'ok', true,
    'participant', jsonb_build_object(
      'id', v_part.id,
      'status', v_part.status,
      'is_organizer', v_part.is_organizer,
      'share_amount', v_part.share_amount,
      'rental_share', v_part.rental_share,
      'escrow_share', v_part.escrow_share
    ),
    'group_rental', jsonb_build_object(
      'id', v_group.id,
      'status', v_group.status,
      'total_amount', v_group.total_amount,
      'escrow_amount', v_group.escrow_amount,
      'expires_at', v_group.expires_at,
      'is_organizer', (v_group.organizer_id = v_uid),
      'organizer_name', COALESCE(NULLIF(v_organizer.full_name, ''), 'Organizer')
    ),
    'booking', jsonb_build_object(
      'id', v_booking.id,
      'booking_code', v_booking.booking_code,
      'start_date', v_booking.start_date,
      'end_date', v_booking.end_date,
      'days_count', v_booking.days_count,
      'delivery_requested', v_booking.delivery_requested,
      'delivery_fee_mad', v_booking.delivery_fee_mad,
      'delivery_distance_km', v_booking.delivery_distance_km,
      'status', v_booking.status
    ),
    'item', jsonb_build_object(
      'id', v_item.id,
      'title', v_item.title,
      'photo', COALESCE(v_item.photos->>0, ''),
      'city', v_item.city,
      'neighborhood', v_item.neighborhood,
      'owner_name', COALESCE(NULLIF(v_owner.full_name, ''), 'LOOPA Owner'),
      'owner_rating', COALESCE(v_owner.rating_avg, 5.0),
      'owner_verified', COALESCE(v_owner.verified_owner, FALSE)
    ),
    'participants', v_participants
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_group_invite_by_token(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_to_group_invite(
  p_token TEXT,
  p_action TEXT,
  p_decline_reason TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_caller_email TEXT;
  v_token_hash TEXT;
  v_part public.group_rental_participants%ROWTYPE;
  v_group public.group_rentals%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
  v_item public.items%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_remaining INTEGER;
  v_new_booking_status TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 401, 'error', 'Authentication required');
  END IF;

  IF p_action NOT IN ('accept_pay', 'decline') THEN
    RETURN jsonb_build_object('ok', false, 'code', 400, 'error', 'Invalid action');
  END IF;

  PERFORM public.expire_stale_group_rentals();

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  v_caller_email := lower(COALESCE(NULLIF(v_profile.email, ''), auth.jwt() ->> 'email', ''));
  v_token_hash := encode(digest(trim(COALESCE(p_token, '')), 'sha256'), 'hex');

  SELECT * INTO v_part
  FROM public.group_rental_participants
  WHERE invite_token_hash = v_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 404, 'error', 'Invitation not found');
  END IF;

  SELECT * INTO v_group FROM public.group_rentals WHERE id = v_part.group_rental_id FOR UPDATE;
  SELECT * INTO v_booking FROM public.bookings WHERE id = v_group.booking_id FOR UPDATE;
  SELECT * INTO v_item FROM public.items WHERE id = v_booking.item_id;

  IF v_part.user_id IS DISTINCT FROM v_uid AND lower(v_part.invited_email) <> v_caller_email THEN
    RETURN jsonb_build_object('ok', false, 'code', 403, 'error', '403 Forbidden: Account email does not match invitation.');
  END IF;

  IF v_group.expires_at <= NOW() OR v_group.status IN ('cancelled', 'expired') THEN
    RETURN jsonb_build_object('ok', false, 'code', 410, 'error', 'This Group Rental invitation has expired or been cancelled.');
  END IF;

  IF v_part.status IN ('paid', 'declined', 'refunded', 'expired') THEN
    RETURN jsonb_build_object('ok', false, 'code', 409, 'error', format('Invitation already marked as %s.', v_part.status));
  END IF;

  IF p_action = 'decline' THEN
    UPDATE public.group_rental_participants
    SET user_id = v_uid,
        status = 'declined',
        decline_reason = left(trim(COALESCE(p_decline_reason, '')), 240),
        responded_at = NOW()
    WHERE id = v_part.id;

    UPDATE public.group_rentals
    SET status = 'partial_declined'
    WHERE id = v_group.id;

    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    VALUES (
      v_group.organizer_id,
      format('Teammate declined Group Rental %s', v_booking.booking_code),
      format('%s declined their %s MAD share for "%s". Invite a replacement, absorb the share, or cancel.', COALESCE(NULLIF(v_profile.full_name, ''), v_part.invited_email), v_part.share_amount, v_item.title),
      format('%s declined their %s MAD share for "%s".', COALESCE(NULLIF(v_profile.full_name, ''), v_part.invited_email), v_part.share_amount, v_item.title),
      'group_rental_declined',
      format('/dashboard?tab=active-loops&booking=%s', v_booking.id),
      format('/dashboard?tab=active-loops&booking=%s', v_booking.id),
      jsonb_build_object('group_rental_id', v_group.id, 'booking_id', v_booking.id, 'participant_id', v_part.id)
    );

    RETURN jsonb_build_object('ok', true, 'status', 'declined');
  END IF;

  -- p_action = 'accept_pay'
  IF v_profile.wallet_balance_mad < v_part.share_amount THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 402,
      'error', format('Insufficient Wallet Solde. Need %s MAD to pay your share.', v_part.share_amount)
    );
  END IF;

  UPDATE public.profiles
  SET wallet_balance_mad = ROUND(wallet_balance_mad - v_part.share_amount, 2)
  WHERE id = v_uid;

  INSERT INTO public.transactions (user_id, booking_id, type, amount_mad, points_delta, description, status)
  VALUES (
    v_uid,
    v_booking.id,
    'deposit_hold',
    -v_part.share_amount,
    0,
    format('Group Rental share hold for %s (%s)', v_item.title, v_booking.booking_code),
    'held'
  );

  UPDATE public.group_rental_participants
  SET user_id = v_uid,
      status = 'paid',
      responded_at = NOW(),
      paid_at = NOW()
  WHERE id = v_part.id;

  -- Check if all participants are now paid
  SELECT COUNT(*) INTO v_remaining
  FROM public.group_rental_participants
  WHERE group_rental_id = v_group.id
    AND status <> 'paid';

  IF v_remaining = 0 THEN
    v_new_booking_status := CASE WHEN v_item.instant_booking THEN 'confirmed' ELSE 'pending' END;

    UPDATE public.group_rentals
    SET status = 'confirmed'
    WHERE id = v_group.id;

    UPDATE public.bookings
    SET status = v_new_booking_status,
        hold_expires_at = NULL
    WHERE id = v_booking.id;

    -- Notify Seller
    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    VALUES (
      v_item.owner_id,
      format('Group Booking %s Funded & Confirmed!', v_booking.booking_code),
      format('All group members paid for "%s" (%s → %s).', v_item.title, v_booking.start_date, v_booking.end_date),
      format('All group members paid for "%s" (%s → %s).', v_item.title, v_booking.start_date, v_booking.end_date),
      'booking',
      format('/dashboard?tab=active-loops&booking=%s', v_booking.id),
      format('/dashboard?tab=active-loops&booking=%s', v_booking.id),
      jsonb_build_object('group_rental_id', v_group.id, 'booking_id', v_booking.id)
    );

    -- Notify all group members
    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    SELECT
      p.user_id,
      format('Group Rental %s Confirmed!', v_booking.booking_code),
      format('100%% funded! Your rental for "%s" (%s → %s) is locked in.', v_item.title, v_booking.start_date, v_booking.end_date),
      format('100%% funded! Your rental for "%s" (%s → %s) is locked in.', v_item.title, v_booking.start_date, v_booking.end_date),
      'group_rental_confirmed',
      format('/dashboard?tab=active-loops&booking=%s', v_booking.id),
      format('/dashboard?tab=active-loops&booking=%s', v_booking.id),
      jsonb_build_object('group_rental_id', v_group.id, 'booking_id', v_booking.id)
    FROM public.group_rental_participants p
    WHERE p.group_rental_id = v_group.id
      AND p.user_id IS NOT NULL;
  ELSE
    -- Notify organizer of payment progress
    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    VALUES (
      v_group.organizer_id,
      format('%s paid their Group Share (%s MAD)', COALESCE(NULLIF(v_profile.full_name, ''), v_part.invited_email), v_part.share_amount),
      format('%s slot(s) remaining for "%s" (%s).', v_remaining, v_item.title, v_booking.booking_code),
      format('%s slot(s) remaining for "%s" (%s).', v_remaining, v_item.title, v_booking.booking_code),
      'group_rental_update',
      format('/dashboard?tab=active-loops&booking=%s', v_booking.id),
      format('/dashboard?tab=active-loops&booking=%s', v_booking.id),
      jsonb_build_object('group_rental_id', v_group.id, 'booking_id', v_booking.id)
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'status', 'paid',
    'group_confirmed', (v_remaining = 0),
    'booking_id', v_booking.id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.respond_to_group_invite(TEXT, TEXT, TEXT) TO authenticated;

-- Organizer Recovery 1: Replace a declined/pending slot with a new teammate email
CREATE OR REPLACE FUNCTION public.replace_group_participant(
  p_group_rental_id UUID,
  p_participant_id UUID,
  p_new_email TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_group public.group_rentals%ROWTYPE;
  v_part public.group_rental_participants%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
  v_item public.items%ROWTYPE;
  v_organizer public.profiles%ROWTYPE;
  v_clean_email TEXT := lower(trim(COALESCE(p_new_email, '')));
  v_raw_token TEXT;
  v_token_hash TEXT;
  v_invitee_uid UUID;
  v_recent_invites INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_group FROM public.group_rentals WHERE id = p_group_rental_id FOR UPDATE;
  IF NOT FOUND OR v_group.organizer_id <> v_uid THEN
    RETURN jsonb_build_object('ok', false, 'code', 403, 'error', '403 Forbidden: Only the organizer can replace participants.');
  END IF;

  IF v_group.expires_at <= NOW() OR v_group.status IN ('cancelled', 'expired', 'confirmed') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Group Rental cannot be modified in its current state.');
  END IF;

  IF v_clean_email !~ '^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Enter a valid replacement email address.');
  END IF;

  SELECT * INTO v_organizer FROM public.profiles WHERE id = v_uid;
  IF v_clean_email = lower(trim(v_organizer.email)) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'You cannot invite your own email address.');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.group_rental_participants
    WHERE group_rental_id = p_group_rental_id
      AND id <> p_participant_id
      AND lower(invited_email) = v_clean_email
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'That email is already in this Group Rental.');
  END IF;

  SELECT COUNT(*) INTO v_recent_invites
  FROM public.group_rental_participants p
  JOIN public.group_rentals g ON g.id = p.group_rental_id
  WHERE g.organizer_id = v_uid
    AND p.is_organizer = FALSE
    AND p.created_at >= NOW() - INTERVAL '1 hour';
  IF v_recent_invites >= 10 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Rate limit reached: max 10 invitations per hour.');
  END IF;

  SELECT * INTO v_part
  FROM public.group_rental_participants
  WHERE id = p_participant_id AND group_rental_id = p_group_rental_id
  FOR UPDATE;
  IF NOT FOUND OR v_part.is_organizer OR v_part.status = 'paid' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only unpaid/declined participant slots can be replaced.');
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = v_group.booking_id;
  SELECT * INTO v_item FROM public.items WHERE id = v_booking.item_id;

  v_raw_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');

  SELECT id INTO v_invitee_uid FROM public.profiles WHERE lower(email) = v_clean_email LIMIT 1;

  UPDATE public.group_rental_participants
  SET user_id = v_invitee_uid,
      invited_email = v_clean_email,
      invite_token_hash = v_token_hash,
      status = 'pending',
      decline_reason = '',
      responded_at = NULL,
      created_at = NOW()
  WHERE id = p_participant_id;

  UPDATE public.group_rentals
  SET status = CASE
    WHEN EXISTS (
      SELECT 1 FROM public.group_rental_participants
      WHERE group_rental_id = p_group_rental_id AND status = 'declined'
    ) THEN 'partial_declined'::public.group_rental_status
    ELSE 'awaiting_payments'::public.group_rental_status
  END
  WHERE id = p_group_rental_id;

  IF v_invitee_uid IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    VALUES (
      v_invitee_uid,
      format('%s invited you to split "%s"', COALESCE(NULLIF(v_organizer.full_name, ''), 'A friend'), v_item.title),
      format('Your share is %s MAD (%s → %s). Respond before the hold expires.', v_part.share_amount, v_booking.start_date, v_booking.end_date),
      format('Your share is %s MAD (%s → %s). Respond before the hold expires.', v_part.share_amount, v_booking.start_date, v_booking.end_date),
      'group_rental_invite',
      format('/group-invite/%s', v_raw_token),
      format('/group-invite/%s', v_raw_token),
      jsonb_build_object('group_rental_id', v_group.id, 'booking_id', v_booking.id, 'invite_token', v_raw_token, 'share_amount', v_part.share_amount)
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Replacement invitation has been sent.',
    'token', v_raw_token,
    'email', v_clean_email,
    'share_amount', v_part.share_amount
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.replace_group_participant(UUID, UUID, TEXT) TO authenticated;

-- Organizer Recovery 2: Absorb & Pay Remaining Share for a declined/pending slot
CREATE OR REPLACE FUNCTION public.absorb_declined_share(
  p_group_rental_id UUID,
  p_participant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_group public.group_rentals%ROWTYPE;
  v_part public.group_rental_participants%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
  v_item public.items%ROWTYPE;
  v_organizer public.profiles%ROWTYPE;
  v_remaining INTEGER;
  v_new_booking_status TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_group FROM public.group_rentals WHERE id = p_group_rental_id FOR UPDATE;
  IF NOT FOUND OR v_group.organizer_id <> v_uid THEN
    RETURN jsonb_build_object('ok', false, 'code', 403, 'error', '403 Forbidden: Only the organizer can absorb shares.');
  END IF;

  IF v_group.expires_at <= NOW() OR v_group.status IN ('cancelled', 'expired', 'confirmed') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Group Rental cannot be updated.');
  END IF;

  SELECT * INTO v_part
  FROM public.group_rental_participants
  WHERE id = p_participant_id AND group_rental_id = p_group_rental_id
  FOR UPDATE;
  IF NOT FOUND OR v_part.status = 'paid' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Participant slot is already paid.');
  END IF;

  SELECT * INTO v_organizer FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF v_organizer.wallet_balance_mad < v_part.share_amount THEN
    RETURN jsonb_build_object('ok', false, 'error', format('Insufficient Wallet Solde (%s MAD needed).', v_part.share_amount));
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = v_group.booking_id FOR UPDATE;
  SELECT * INTO v_item FROM public.items WHERE id = v_booking.item_id;

  UPDATE public.profiles
  SET wallet_balance_mad = ROUND(wallet_balance_mad - v_part.share_amount, 2)
  WHERE id = v_uid;

  INSERT INTO public.transactions (user_id, booking_id, type, amount_mad, points_delta, description, status)
  VALUES (
    v_uid,
    v_booking.id,
    'deposit_hold',
    -v_part.share_amount,
    0,
    format('Absorbed unpaid group share for %s (%s)', v_item.title, v_booking.booking_code),
    'held'
  );

  UPDATE public.group_rental_participants
  SET status = 'paid',
      responded_at = NOW(),
      paid_at = NOW()
  WHERE id = p_participant_id;

  SELECT COUNT(*) INTO v_remaining
  FROM public.group_rental_participants
  WHERE group_rental_id = v_group.id AND status <> 'paid';

  IF v_remaining = 0 THEN
    v_new_booking_status := CASE WHEN v_item.instant_booking THEN 'confirmed' ELSE 'pending' END;
    UPDATE public.group_rentals SET status = 'confirmed' WHERE id = v_group.id;
    UPDATE public.bookings SET status = v_new_booking_status, hold_expires_at = NULL WHERE id = v_booking.id;

    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    VALUES (
      v_item.owner_id,
      format('Group Booking %s Funded & Confirmed!', v_booking.booking_code),
      format('All shares funded for "%s" (%s → %s).', v_item.title, v_booking.start_date, v_booking.end_date),
      format('All shares funded for "%s" (%s → %s).', v_item.title, v_booking.start_date, v_booking.end_date),
      'booking',
      format('/dashboard?tab=active-loops&booking=%s', v_booking.id),
      format('/dashboard?tab=active-loops&booking=%s', v_booking.id),
      jsonb_build_object('group_rental_id', v_group.id, 'booking_id', v_booking.id)
    );
  ELSE
    UPDATE public.group_rentals
    SET status = CASE
      WHEN EXISTS (SELECT 1 FROM public.group_rental_participants WHERE group_rental_id = v_group.id AND status = 'declined')
        THEN 'partial_declined'::public.group_rental_status
      ELSE 'awaiting_payments'::public.group_rental_status
    END
    WHERE id = v_group.id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'group_confirmed', (v_remaining = 0));
END;
$$;

GRANT EXECUTE ON FUNCTION public.absorb_declined_share(UUID, UUID) TO authenticated;

-- Organizer Recovery 3: Cancel Group Rental & auto-refund all paid teammates
CREATE OR REPLACE FUNCTION public.cancel_group_rental(p_group_rental_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_group public.group_rentals%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
  v_item public.items%ROWTYPE;
  v_part RECORD;
  v_refunded_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_group FROM public.group_rentals WHERE id = p_group_rental_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Group Rental not found');
  END IF;

  IF v_group.organizer_id <> v_uid AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'code', 403, 'error', '403 Forbidden: Only the organizer can cancel this Group Rental.');
  END IF;

  IF v_group.status IN ('cancelled', 'expired', 'confirmed') THEN
    RETURN jsonb_build_object('ok', false, 'error', format('Group Rental is already %s.', v_group.status));
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = v_group.booking_id FOR UPDATE;
  SELECT * INTO v_item FROM public.items WHERE id = v_booking.item_id;

  FOR v_part IN
    SELECT * FROM public.group_rental_participants
    WHERE group_rental_id = v_group.id AND status = 'paid' AND user_id IS NOT NULL
    FOR UPDATE
  LOOP
    v_refunded_count := v_refunded_count + 1;
    UPDATE public.profiles
    SET wallet_balance_mad = ROUND(wallet_balance_mad + v_part.share_amount, 2)
    WHERE id = v_part.user_id;

    INSERT INTO public.transactions (user_id, booking_id, type, amount_mad, points_delta, description, status)
    VALUES (
      v_part.user_id,
      v_booking.id,
      'group_refund',
      v_part.share_amount,
      0,
      format('Refund for cancelled Group Rental %s (%s)', v_booking.booking_code, v_item.title),
      'refunded'
    );

    UPDATE public.group_rental_participants SET status = 'refunded' WHERE id = v_part.id;

    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    VALUES (
      v_part.user_id,
      format('Group Rental %s Cancelled — Refunded', v_booking.booking_code),
      format('%s MAD has been refunded to your LOOPA Wallet.', v_part.share_amount),
      format('%s MAD has been refunded to your LOOPA Wallet.', v_part.share_amount),
      'group_rental_refund',
      '/dashboard?tab=wallet',
      '/dashboard?tab=wallet',
      jsonb_build_object('group_rental_id', v_group.id, 'booking_id', v_booking.id, 'refunded_mad', v_part.share_amount)
    );
  END LOOP;

  UPDATE public.group_rental_participants
  SET status = 'expired'
  WHERE group_rental_id = v_group.id AND status IN ('pending', 'accepted', 'declined');

  UPDATE public.group_rentals SET status = 'cancelled' WHERE id = v_group.id;
  UPDATE public.bookings SET status = 'cancelled', hold_expires_at = NULL WHERE id = v_booking.id;

  RETURN jsonb_build_object('ok', true, 'refunded_participants', v_refunded_count);
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_group_rental(UUID) TO authenticated;

-- ============================================================================
-- 9. HARDEN SOLO BOOKING RPC (Server-Side Price, Delivery & KYC Enforcement)
-- ============================================================================

DROP FUNCTION IF EXISTS public.create_booking_with_wallet(UUID, DATE, DATE, INTEGER, NUMERIC, NUMERIC, BOOLEAN, NUMERIC, NUMERIC, NUMERIC, NUMERIC, INTEGER, TEXT, TEXT, TEXT, BOOLEAN, JSONB);
CREATE OR REPLACE FUNCTION public.create_booking_with_wallet(
  p_item_id UUID,
  p_start_date DATE,
  p_end_date DATE,
  p_days_count INTEGER DEFAULT NULL,
  p_base_amount_mad NUMERIC DEFAULT NULL,
  p_discount_mad NUMERIC DEFAULT NULL,
  p_delivery_requested BOOLEAN DEFAULT FALSE,
  p_delivery_fee_mad NUMERIC DEFAULT 0,
  p_platform_commission_mad NUMERIC DEFAULT NULL,
  p_deposit_mad NUMERIC DEFAULT NULL,
  p_total_paid_mad NUMERIC DEFAULT NULL,
  p_points_earned INTEGER DEFAULT NULL,
  p_booking_code TEXT DEFAULT NULL,
  p_handover_otp TEXT DEFAULT NULL,
  p_return_otp TEXT DEFAULT NULL,
  p_is_group_rental BOOLEAN DEFAULT FALSE,
  p_group_members JSONB DEFAULT '[]'::jsonb,
  p_renter_lat DOUBLE PRECISION DEFAULT NULL,
  p_renter_lng DOUBLE PRECISION DEFAULT NULL,
  p_delivery_multiplier INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_item public.items%ROWTYPE;
  v_renter public.profiles%ROWTYPE;
  v_booking_id UUID;
  v_status TEXT;
  v_days INTEGER;
  v_base NUMERIC(12, 2);
  v_discount NUMERIC(12, 2);
  v_after_discount NUMERIC(12, 2);
  v_commission NUMERIC(12, 2);
  v_delivery_quote JSONB;
  v_delivery_fee NUMERIC(12, 2) := 0;
  v_delivery_km NUMERIC(8, 2) := NULL;
  v_delivery_rate NUMERIC(6, 2) := NULL;
  v_delivery_tier TEXT := '';
  v_deposit NUMERIC(12, 2);
  v_total NUMERIC(12, 2);
  v_points INTEGER;
  v_code TEXT;
  v_handover TEXT;
  v_return TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  PERFORM public.expire_stale_group_rentals();

  SELECT * INTO v_item FROM public.items WHERE id = p_item_id FOR UPDATE;
  IF NOT FOUND OR v_item.status <> 'available' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Item is not available');
  END IF;

  IF v_item.owner_id = auth.uid() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'You cannot book your own listing');
  END IF;

  IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date < p_start_date OR p_start_date < CURRENT_DATE THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid booking date range');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.item_blocked_dates d
    WHERE d.item_id = p_item_id AND d.blocked_date BETWEEN p_start_date AND p_end_date
  ) OR EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(COALESCE(v_item.blocked_dates, '[]'::jsonb)) AS bd(val)
    WHERE bd.val ~ '^\d{4}-\d{2}-\d{2}$' AND bd.val::DATE BETWEEN p_start_date AND p_end_date
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Selected dates include dates blocked by the owner');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE item_id = p_item_id
      AND status IN ('pending', 'pending_hold', 'confirmed', 'handover_verified', 'active', 'return_verified', 'disputed')
      AND daterange(start_date, end_date, '[]') && daterange(p_start_date, p_end_date, '[]')
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Selected dates overlap with an existing booking');
  END IF;

  SELECT * INTO v_renter FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Profile not found');
  END IF;

  -- Server-side pricing (never trust client price parameters)
  v_days := (p_end_date - p_start_date) + 1;
  v_base := ROUND((v_item.daily_price_mad * v_days)::NUMERIC, 2);
  v_discount := ROUND((v_base * (COALESCE(v_item.last_minute_discount_pct, 0) / 100.0))::NUMERIC, 2);
  v_after_discount := GREATEST(0, v_base - v_discount);
  v_commission := ROUND((v_after_discount * 0.15)::NUMERIC, 2);
  v_deposit := ROUND(COALESCE(v_item.deposit_mad, 0)::NUMERIC, 2);

  IF v_deposit >= 1000 AND COALESCE(v_renter.kyc_status, 'unverified') NOT IN ('approved', 'verified') AND NOT COALESCE(v_renter.verified_owner, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'High-value gear (deposit >= 1,000 MAD) requires CIN verification first (/verify).'
    );
  END IF;

  IF p_delivery_requested THEN
    IF COALESCE(v_renter.membership_tier, 'none') <> 'none' THEN
      v_delivery_fee := 0;
      v_delivery_tier := 'Membership Free Delivery';
    ELSE
      v_delivery_quote := public.calculate_delivery_quote(p_item_id, p_renter_lat, p_renter_lng, p_delivery_multiplier);
      IF NOT COALESCE((v_delivery_quote->>'ok')::BOOLEAN, FALSE) THEN
        RETURN jsonb_build_object('ok', false, 'error', COALESCE(v_delivery_quote->>'error', 'Unable to calculate delivery fee'));
      END IF;
      IF COALESCE((v_delivery_quote->>'max_exceeded')::BOOLEAN, FALSE) THEN
        RETURN jsonb_build_object('ok', false, 'error', v_delivery_quote->>'message');
      END IF;
      v_delivery_fee := COALESCE((v_delivery_quote->>'delivery_fee')::NUMERIC, 0);
      v_delivery_km := (v_delivery_quote->>'distance_km')::NUMERIC;
      v_delivery_rate := (v_delivery_quote->>'rate_per_km')::NUMERIC;
      v_delivery_tier := COALESCE(v_delivery_quote->>'tier_label', '');
    END IF;
  END IF;

  v_total := ROUND((v_after_discount + v_delivery_fee + v_deposit)::NUMERIC, 2);
  v_points := GREATEST(40, ROUND((v_after_discount * 0.8)::NUMERIC)::INTEGER);

  IF v_renter.wallet_balance_mad < v_total THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Insufficient wallet Solde');
  END IF;

  UPDATE public.profiles
  SET wallet_balance_mad = ROUND(wallet_balance_mad - v_total, 2)
  WHERE id = auth.uid();

  v_status := CASE WHEN v_item.instant_booking THEN 'confirmed' ELSE 'pending' END;
  v_code := COALESCE(NULLIF(trim(p_booking_code), ''), 'LP-' || upper(substr(replace(uuid_generate_v4()::TEXT, '-', ''), 1, 6)));
  v_handover := COALESCE(NULLIF(trim(p_handover_otp), ''), lpad((floor(random() * 9000 + 1000))::INTEGER::TEXT, 4, '0'));
  v_return := COALESCE(NULLIF(trim(p_return_otp), ''), lpad((floor(random() * 9000 + 1000))::INTEGER::TEXT, 4, '0'));

  INSERT INTO public.bookings (
    booking_code, item_id, renter_id, owner_id, start_date, end_date, days_count,
    base_amount_mad, discount_mad, delivery_requested, delivery_fee_mad,
    delivery_distance_km, delivery_rate_per_km, delivery_multiplier, delivery_tier,
    platform_commission_mad, deposit_mad, total_paid_mad, points_earned, status,
    handover_otp, return_otp, is_group_rental, group_members
  )
  VALUES (
    v_code, p_item_id, auth.uid(), v_item.owner_id, p_start_date, p_end_date, v_days,
    v_base, v_discount, p_delivery_requested, v_delivery_fee,
    v_delivery_km, v_delivery_rate, CASE WHEN p_delivery_multiplier >= 2 THEN 2 ELSE 1 END, v_delivery_tier,
    v_commission, v_deposit, v_total, v_points, v_status,
    v_handover, v_return, FALSE, '[]'::jsonb
  )
  RETURNING id INTO v_booking_id;

  INSERT INTO public.transactions (user_id, booking_id, type, amount_mad, points_delta, description, status)
  VALUES (
    auth.uid(),
    v_booking_id,
    'deposit_hold',
    -v_total,
    0,
    format('Escrow rental & deposit hold for %s (%s)', v_item.title, v_code),
    'held'
  );

  INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url)
  VALUES (
    v_item.owner_id,
    format('New Booking %s', v_code),
    format('%s booked %s (%s -> %s).', COALESCE(NULLIF(v_renter.full_name, ''), 'A renter'), v_item.title, p_start_date, p_end_date),
    format('%s booked %s (%s -> %s).', COALESCE(NULLIF(v_renter.full_name, ''), 'A renter'), v_item.title, p_start_date, p_end_date),
    'booking',
    format('/dashboard?tab=active-loops&booking=%s', v_booking_id),
    format('/dashboard?tab=active-loops&booking=%s', v_booking_id)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'booking_id', v_booking_id,
    'booking_code', v_code,
    'handover_otp', v_handover,
    'total_paid_mad', v_total
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_booking_with_wallet(UUID, DATE, DATE, INTEGER, NUMERIC, NUMERIC, BOOLEAN, NUMERIC, NUMERIC, NUMERIC, NUMERIC, INTEGER, TEXT, TEXT, TEXT, BOOLEAN, JSONB, DOUBLE PRECISION, DOUBLE PRECISION, INTEGER) TO authenticated;

-- ============================================================================
-- 10. REALTIME PUBLICATION SYNC
-- ============================================================================

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['group_rentals', 'group_rental_participants', 'item_blocked_dates', 'bookings', 'notifications']
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';

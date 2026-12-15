-- ============================================================================
-- LOOPA — 100% Free-Tier AI Chat Security, Moderation & Suspension Architecture
-- Adds account strike/suspension lifecycle, anti-bypass REVOKE INSERT on messages,
-- audit incidents table, suspension appeals workflow, and server-side RPC guards.
-- Note: Indexed as 012_ because 011_item_publish_location_availability.sql exists.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- 1. EXTEND PROFILES WITH ACCOUNT STRIKES & SUSPENSION METADATA
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS violation_strikes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS suspended_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT DEFAULT '';

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_account_status_check;
UPDATE public.profiles
SET account_status = 'active'
WHERE account_status IS NULL
   OR account_status NOT IN ('active', 'warned', 'suspended', 'banned');

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_account_status_check CHECK (
    account_status IN ('active', 'warned', 'suspended', 'banned')
  );

-- Lock violation_strikes & suspended_until alongside account_status against PostgREST tampering
CREATE OR REPLACE FUNCTION public.enforce_profile_update_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('app.bypass_profile_guard', true) = '1'
     OR public.is_admin()
     OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.account_status IS DISTINCT FROM OLD.account_status
     OR NEW.violation_strikes IS DISTINCT FROM OLD.violation_strikes
     OR NEW.suspended_until IS DISTINCT FROM OLD.suspended_until
     OR NEW.suspension_reason IS DISTINCT FROM OLD.suspension_reason
     OR NEW.wallet_balance_mad IS DISTINCT FROM OLD.wallet_balance_mad
     OR NEW.loopa_points IS DISTINCT FROM OLD.loopa_points
     OR NEW.membership_tier IS DISTINCT FROM OLD.membership_tier
     OR NEW.verified_owner IS DISTINCT FROM OLD.verified_owner
     OR NEW.rating_avg IS DISTINCT FROM OLD.rating_avg
     OR NEW.total_rentals IS DISTINCT FROM OLD.total_rentals
     OR NEW.purchases_avoided IS DISTINCT FROM OLD.purchases_avoided
     OR NEW.co2_saved_kg IS DISTINCT FROM OLD.co2_saved_kg THEN
    RAISE EXCEPTION 'Forbidden update to protected profile fields' USING ERRCODE = '42501';
  END IF;

  IF NEW.kyc_status IS DISTINCT FROM OLD.kyc_status THEN
    IF NOT (OLD.kyc_status IN ('none', 'unverified', 'rejected') AND NEW.kyc_status = 'pending') THEN
      RAISE EXCEPTION 'Only Admin can approve or change verified KYC status' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. EXTEND MESSAGES & CONVERSATIONS + ANTI-BYPASS DB LOCKDOWN
-- ============================================================================

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS is_frozen BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS frozen_reason TEXT DEFAULT '';

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS moderation_flag TEXT;

-- CRITICAL ANTI-BYPASS SECURITY:
-- Clients CANNOT insert into public.messages directly from browser/DevTools.
-- All messages MUST pass through the send-moderated-message Edge Function (service_role).
DROP POLICY IF EXISTS "Users can send messages" ON public.messages;
DROP POLICY IF EXISTS "Authenticated users can insert messages" ON public.messages;
REVOKE INSERT ON public.messages FROM anon, authenticated;
GRANT INSERT ON public.messages TO service_role;

-- Update SELECT policy so blocked messages are never leaked back to standard users
DROP POLICY IF EXISTS "Messages visible to sender, receiver, or admin" ON public.messages;
CREATE POLICY "Messages visible to sender, receiver, or admin" ON public.messages
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (auth.uid() IN (sender_id, receiver_id) AND is_blocked = FALSE)
  );

-- ============================================================================
-- 3. MODERATION INCIDENTS & SUSPENSION APPEALS TABLES + STRICT RLS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.moderation_incidents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID REFERENCES public.conversations(id) ON DELETE SET NULL,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  violation_type TEXT NOT NULL CHECK (
    violation_type IN ('none', 'profanity', 'off_platform_bypass', 'mutual_collusion', 'harassment')
  ),
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  involved_parties TEXT NOT NULL CHECK (involved_parties IN ('sender_only', 'both_users')),
  original_content TEXT NOT NULL,
  ai_provider TEXT NOT NULL DEFAULT 'regex',
  ai_confidence NUMERIC(4, 3) NOT NULL DEFAULT 1.000,
  ai_reasoning TEXT DEFAULT '',
  action_taken TEXT NOT NULL DEFAULT 'blocked',
  reviewed_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_moderation_incidents_sender_created
  ON public.moderation_incidents (sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moderation_incidents_reviewed
  ON public.moderation_incidents (reviewed_by_admin, created_at DESC);

ALTER TABLE public.moderation_incidents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read moderation incidents" ON public.moderation_incidents;
CREATE POLICY "Admins read moderation incidents" ON public.moderation_incidents
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins update moderation incidents" ON public.moderation_incidents;
CREATE POLICY "Admins update moderation incidents" ON public.moderation_incidents
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

REVOKE INSERT, UPDATE, DELETE ON public.moderation_incidents FROM anon;
REVOKE INSERT, DELETE ON public.moderation_incidents FROM authenticated;
GRANT ALL ON public.moderation_incidents TO service_role;

CREATE TABLE IF NOT EXISTS public.suspension_appeals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  incident_id UUID REFERENCES public.moderation_incidents(id) ON DELETE SET NULL,
  appeal_message TEXT NOT NULL CHECK (char_length(trim(appeal_message)) BETWEEN 5 AND 500),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_notes TEXT DEFAULT '',
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_suspension_appeals_user_status
  ON public.suspension_appeals (user_id, status, created_at DESC);
-- Allow at most 1 pending appeal per user at any point in time
CREATE UNIQUE INDEX IF NOT EXISTS idx_suspension_appeals_one_pending_per_user
  ON public.suspension_appeals (user_id)
  WHERE status = 'pending';

ALTER TABLE public.suspension_appeals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own appeals or admin" ON public.suspension_appeals;
CREATE POLICY "Users read own appeals or admin" ON public.suspension_appeals
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users insert own pending appeal" ON public.suspension_appeals;
CREATE POLICY "Users insert own pending appeal" ON public.suspension_appeals
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND resolved_by IS NULL
    AND resolved_at IS NULL
  );

DROP POLICY IF EXISTS "Admins update suspension appeals" ON public.suspension_appeals;
CREATE POLICY "Admins update suspension appeals" ON public.suspension_appeals
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 4. EXTEND NOTIFICATIONS CONSTRAINT FOR MODERATION EVENTS
-- ============================================================================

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
     'group_rental_refund',
     'account_suspended',
     'account_banned',
     'moderation_warning',
     'appeal_approved',
     'appeal_rejected'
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
      'group_rental_refund',
      'account_suspended',
      'account_banned',
      'moderation_warning',
      'appeal_approved',
      'appeal_rejected'
    )
  );

-- ============================================================================
-- 5. ACCOUNT ACTIVE HELPER & BOOKING RPC SUSPENSION GUARDS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_user_active(p_uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT
        CASE
          WHEN p.account_status IN ('active', 'warned') THEN TRUE
          WHEN p.account_status = 'suspended' AND p.suspended_until IS NOT NULL AND p.suspended_until <= NOW() THEN TRUE
          ELSE FALSE
        END
      FROM public.profiles p
      WHERE p.id = p_uid
    ),
    FALSE
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_user_active(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_active_account()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    (CASE WHEN auth.uid() IS NULL THEN TRUE ELSE public.is_user_active(auth.uid()) END),
    TRUE
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_active_account() TO anon, authenticated, service_role;

-- Harden create_group_booking from 010 to enforce public.is_user_active(auth.uid()) -> 42501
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

  IF NOT public.is_user_active(v_uid) THEN
    RAISE EXCEPTION 'Account is currently suspended' USING ERRCODE = '42501';
  END IF;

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

  SELECT COUNT(*) INTO v_recent_invites
  FROM public.group_rental_participants p
  JOIN public.group_rentals g ON g.id = p.group_rental_id
  WHERE g.organizer_id = v_uid
    AND p.is_organizer = FALSE
    AND p.created_at >= NOW() - INTERVAL '1 hour';

  IF v_recent_invites + array_length(v_clean_emails, 1) > 10 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Rate limit reached: max 10 group invitations per hour.');
  END IF;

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

  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.item_id = p_item_id
      AND b.status IN ('pending', 'pending_hold', 'confirmed', 'handover_verified', 'active', 'return_verified', 'disputed')
      AND daterange(b.start_date, b.end_date, '[]') && daterange(p_start_date, p_end_date, '[]')
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Selected dates overlap with an existing booking or hold');
  END IF;

  v_days := (p_end_date - p_start_date) + 1;
  v_base := ROUND((v_item.daily_price_mad * v_days)::NUMERIC, 2);
  v_discount := ROUND((v_base * (COALESCE(v_item.last_minute_discount_pct, 0) / 100.0))::NUMERIC, 2);
  v_after_discount := GREATEST(0, v_base - v_discount);
  v_commission := ROUND((v_after_discount * 0.15)::NUMERIC, 2);
  v_escrow := ROUND(COALESCE(v_item.deposit_mad, 0)::NUMERIC, 2);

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

  PERFORM set_config('app.bypass_profile_guard', '1', true);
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

-- Harden create_booking_with_wallet from 010 to enforce public.is_user_active(auth.uid()) -> 42501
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
SET search_path = public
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

  IF NOT public.is_user_active(auth.uid()) THEN
    RAISE EXCEPTION 'Account is currently suspended' USING ERRCODE = '42501';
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

  PERFORM set_config('app.bypass_profile_guard', '1', true);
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

-- ============================================================================
-- 6. ATOMIC MODERATION PENALTY & APPEAL RPCS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.apply_chat_moderation_penalty(
  p_conversation_id UUID,
  p_sender_id UUID,
  p_receiver_id UUID,
  p_violation_type TEXT,
  p_severity TEXT,
  p_involved_parties TEXT,
  p_original_content TEXT,
  p_ai_provider TEXT,
  p_ai_confidence NUMERIC,
  p_ai_reasoning TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_targets UUID[];
  v_uid UUID;
  v_prof public.profiles%ROWTYPE;
  v_new_strikes INTEGER;
  v_new_status TEXT;
  v_new_until TIMESTAMPTZ;
  v_reason TEXT;
  v_action_taken TEXT := 'blocked_warned';
  v_incident_id UUID;
  v_outcomes JSONB := '[]'::jsonb;
BEGIN
  IF p_involved_parties = 'both_users' AND p_receiver_id IS NOT NULL AND p_receiver_id <> p_sender_id THEN
    v_targets := ARRAY[p_sender_id, p_receiver_id];
  ELSE
    v_targets := ARRAY[p_sender_id];
  END IF;

  PERFORM set_config('app.bypass_profile_guard', '1', true);

  FOREACH v_uid IN ARRAY v_targets
  LOOP
    SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;
    IF NOT FOUND OR v_prof.role = 'admin' THEN
      CONTINUE;
    END IF;

    v_new_strikes := COALESCE(v_prof.violation_strikes, 0) + 1;
    v_reason := COALESCE(NULLIF(trim(p_ai_reasoning), ''), format('LOOPA Safety Violation (%s)', p_violation_type));

    IF v_new_strikes >= 3 THEN
      v_new_status := 'banned';
      v_new_until := NULL;
      v_action_taken := 'banned';
    ELSIF p_involved_parties = 'both_users'
          OR p_severity IN ('high', 'critical')
          OR v_new_strikes >= 2 THEN
      v_new_status := 'suspended';
      v_new_until := NOW() + INTERVAL '7 days';
      v_action_taken := 'suspended_7d';
    ELSE
      v_new_status := 'warned';
      v_new_until := NULL;
      v_action_taken := 'warned_blocked';
    END IF;

    UPDATE public.profiles
    SET
      account_status = v_new_status,
      violation_strikes = v_new_strikes,
      suspended_until = v_new_until,
      suspension_reason = CASE WHEN v_new_status IN ('suspended', 'banned') THEN v_reason ELSE suspension_reason END
    WHERE id = v_uid;

    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    VALUES (
      v_uid,
      CASE
        WHEN v_new_status = 'banned' THEN 'Account Permanently Banned'
        WHEN v_new_status = 'suspended' THEN 'Account Temporarily Suspended (7 Days)'
        ELSE 'LOOPA Safety Warning'
      END,
      v_reason,
      v_reason,
      CASE
        WHEN v_new_status = 'banned' THEN 'account_banned'
        WHEN v_new_status = 'suspended' THEN 'account_suspended'
        ELSE 'moderation_warning'
      END,
      CASE WHEN v_new_status IN ('suspended', 'banned') THEN '/account-suspended' ELSE '/dashboard?tab=messages' END,
      CASE WHEN v_new_status IN ('suspended', 'banned') THEN '/account-suspended' ELSE '/dashboard?tab=messages' END,
      jsonb_build_object(
        'violation_type', p_violation_type,
        'severity', p_severity,
        'strikes', v_new_strikes,
        'account_status', v_new_status,
        'suspended_until', v_new_until
      )
    );

    v_outcomes := v_outcomes || jsonb_build_array(
      jsonb_build_object(
        'user_id', v_uid,
        'account_status', v_new_status,
        'strikes', v_new_strikes,
        'suspended_until', v_new_until
      )
    );
  END LOOP;

  -- Freeze conversation immediately on mutual collusion
  IF p_involved_parties = 'both_users' AND p_conversation_id IS NOT NULL THEN
    UPDATE public.conversations
    SET
      is_frozen = TRUE,
      frozen_reason = COALESCE(NULLIF(trim(p_ai_reasoning), ''), 'Mutual off-platform bypass detected.')
    WHERE id = p_conversation_id;
  ELSIF p_involved_parties = 'sender_only' AND p_receiver_id IS NOT NULL AND p_receiver_id <> p_sender_id THEN
    -- Show a subtle safety warning to the innocent receiver without penalizing them
    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    VALUES (
      p_receiver_id,
      'LOOPA Shield Blocked an Unsafe Message',
      'A message attempting off-platform contact or inappropriate language was blocked. Your account remains safe — always stay on LOOPA for Escrow protection.',
      'A message attempting off-platform contact or inappropriate language was blocked. Your account remains safe — always stay on LOOPA for Escrow protection.',
      'moderation_warning',
      '/dashboard?tab=messages',
      '/dashboard?tab=messages',
      jsonb_build_object('conversation_id', p_conversation_id, 'protected_innocent_user', true)
    );
  END IF;

  INSERT INTO public.moderation_incidents (
    conversation_id,
    sender_id,
    receiver_id,
    violation_type,
    severity,
    involved_parties,
    original_content,
    ai_provider,
    ai_confidence,
    ai_reasoning,
    action_taken
  )
  VALUES (
    p_conversation_id,
    p_sender_id,
    p_receiver_id,
    CASE WHEN p_violation_type IN ('none', 'profanity', 'off_platform_bypass', 'mutual_collusion', 'harassment')
      THEN p_violation_type ELSE 'off_platform_bypass' END,
    CASE WHEN p_severity IN ('low', 'medium', 'high', 'critical')
      THEN p_severity ELSE 'medium' END,
    CASE WHEN p_involved_parties = 'both_users' THEN 'both_users' ELSE 'sender_only' END,
    COALESCE(p_original_content, ''),
    COALESCE(NULLIF(trim(p_ai_provider), ''), 'regex'),
    LEAST(1.000, GREATEST(0.000, COALESCE(p_ai_confidence, 1.000))),
    COALESCE(p_ai_reasoning, ''),
    v_action_taken
  )
  RETURNING id INTO v_incident_id;

  RETURN jsonb_build_object(
    'ok', true,
    'incident_id', v_incident_id,
    'action_taken', v_action_taken,
    'involved_parties', p_involved_parties,
    'outcomes', v_outcomes
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_chat_moderation_penalty(UUID, UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_chat_moderation_penalty(UUID, UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT) TO service_role;

-- Suspended / Banned users can submit 1 pending appeal (max 500 chars)
CREATE OR REPLACE FUNCTION public.submit_suspension_appeal(p_message TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_msg TEXT := trim(COALESCE(p_message, ''));
  v_latest_incident_id UUID;
  v_appeal_id UUID;
  v_admin RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  IF char_length(v_msg) < 5 OR char_length(v_msg) > 500 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Appeal message must be between 5 and 500 characters.');
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_prof.account_status NOT IN ('suspended', 'banned') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only suspended or banned accounts can submit an appeal.');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.suspension_appeals
    WHERE user_id = v_uid AND status = 'pending'
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'You already have a pending appeal under Admin review.');
  END IF;

  SELECT id INTO v_latest_incident_id
  FROM public.moderation_incidents
  WHERE sender_id = v_uid OR (receiver_id = v_uid AND involved_parties = 'both_users')
  ORDER BY created_at DESC
  LIMIT 1;

  INSERT INTO public.suspension_appeals (user_id, incident_id, appeal_message, status)
  VALUES (v_uid, v_latest_incident_id, v_msg, 'pending')
  RETURNING id INTO v_appeal_id;

  FOR v_admin IN SELECT id FROM public.profiles WHERE role = 'admin'
  LOOP
    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    VALUES (
      v_admin.id,
      'New Suspension Appeal Submitted',
      format('%s appealed their %s status.', COALESCE(NULLIF(v_prof.full_name, ''), v_prof.email), v_prof.account_status),
      format('%s appealed their %s status.', COALESCE(NULLIF(v_prof.full_name, ''), v_prof.email), v_prof.account_status),
      'moderation',
      '/admin?tab=chat-moderation',
      '/admin?tab=chat-moderation',
      jsonb_build_object('appeal_id', v_appeal_id, 'user_id', v_uid)
    );
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'appeal_id', v_appeal_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_suspension_appeal(TEXT) TO authenticated;

-- Admin-only resolution of a suspension appeal
CREATE OR REPLACE FUNCTION public.admin_resolve_moderation_appeal(
  p_appeal_id UUID,
  p_decision TEXT,
  p_admin_notes TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid UUID := auth.uid();
  v_appeal public.suspension_appeals%ROWTYPE;
  v_decision TEXT := lower(trim(COALESCE(p_decision, '')));
  v_notes TEXT := trim(COALESCE(p_admin_notes, ''));
BEGIN
  IF v_admin_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required' USING ERRCODE = '42501';
  END IF;

  IF v_decision NOT IN ('approved', 'rejected') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Decision must be approved or rejected');
  END IF;

  SELECT * INTO v_appeal FROM public.suspension_appeals WHERE id = p_appeal_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Appeal not found');
  END IF;

  UPDATE public.suspension_appeals
  SET
    status = v_decision,
    admin_notes = v_notes,
    resolved_by = v_admin_uid,
    resolved_at = NOW()
  WHERE id = p_appeal_id;

  IF v_appeal.incident_id IS NOT NULL THEN
    UPDATE public.moderation_incidents
    SET reviewed_by_admin = TRUE
    WHERE id = v_appeal.incident_id;
  END IF;

  PERFORM set_config('app.bypass_profile_guard', '1', true);

  IF v_decision = 'approved' THEN
    UPDATE public.profiles
    SET
      account_status = 'active',
      suspended_until = NULL,
      suspension_reason = ''
    WHERE id = v_appeal.user_id;

    -- Unfreeze conversations involving this reinstated user if no active collusion restriction remains
    UPDATE public.conversations
    SET is_frozen = FALSE, frozen_reason = ''
    WHERE (participant_a = v_appeal.user_id OR participant_b = v_appeal.user_id)
      AND is_frozen = TRUE;

    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    VALUES (
      v_appeal.user_id,
      'Account Reinstated by LOOPA',
      COALESCE(NULLIF(v_notes, ''), 'Your appeal was approved and your LOOPA account has been reinstated.'),
      COALESCE(NULLIF(v_notes, ''), 'Your appeal was approved and your LOOPA account has been reinstated.'),
      'appeal_approved',
      '/dashboard',
      '/dashboard',
      jsonb_build_object('appeal_id', p_appeal_id, 'decision', 'approved')
    );
  ELSE
    UPDATE public.profiles
    SET
      account_status = 'banned',
      suspended_until = NULL,
      suspension_reason = COALESCE(NULLIF(v_notes, ''), suspension_reason)
    WHERE id = v_appeal.user_id;

    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    VALUES (
      v_appeal.user_id,
      'Suspension Appeal Rejected',
      COALESCE(NULLIF(v_notes, ''), 'After Admin review, the moderation decision has been upheld.'),
      COALESCE(NULLIF(v_notes, ''), 'After Admin review, the moderation decision has been upheld.'),
      'appeal_rejected',
      '/account-suspended',
      '/account-suspended',
      jsonb_build_object('appeal_id', p_appeal_id, 'decision', 'rejected')
    );
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, admin_email, action, target_type, target_id, details)
  VALUES (
    v_admin_uid,
    COALESCE((SELECT email FROM public.profiles WHERE id = v_admin_uid), ''),
    CASE WHEN v_decision = 'approved' THEN 'appeal_approved' ELSE 'appeal_rejected' END,
    'suspension_appeal',
    p_appeal_id::TEXT,
    jsonb_build_object('user_id', v_appeal.user_id, 'admin_notes', v_notes)
  );

  RETURN jsonb_build_object('ok', true, 'decision', v_decision, 'user_id', v_appeal.user_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_resolve_moderation_appeal(UUID, TEXT, TEXT) TO authenticated;

-- Admin-only Stealth Chat RPC fallback so Admin support threads work even without Edge Function latency
CREATE OR REPLACE FUNCTION public.admin_send_support_message(
  p_conversation_id UUID,
  p_booking_id UUID,
  p_receiver_id UUID,
  p_content TEXT,
  p_attachment_url TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_msg public.messages%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required' USING ERRCODE = '42501';
  END IF;

  IF p_receiver_id IS NULL OR NULLIF(trim(COALESCE(p_content, '')), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Receiver and content are required');
  END IF;

  INSERT INTO public.messages (
    conversation_id,
    booking_id,
    sender_id,
    receiver_id,
    content,
    message_type,
    attachment_url,
    is_admin_message,
    is_blocked,
    moderation_flag
  )
  VALUES (
    p_conversation_id,
    p_booking_id,
    v_uid,
    p_receiver_id,
    trim(p_content),
    'admin',
    COALESCE(p_attachment_url, ''),
    TRUE,
    FALSE,
    'admin_exempt'
  )
  RETURNING * INTO v_msg;

  RETURN jsonb_build_object('ok', true, 'message', row_to_json(v_msg)::jsonb);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_send_support_message(UUID, UUID, UUID, TEXT, TEXT) TO authenticated;

-- ============================================================================
-- 7. REALTIME PUBLICATION SYNC
-- ============================================================================

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['profiles', 'messages', 'conversations', 'notifications', 'moderation_incidents', 'suspension_appeals']
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      EXCEPTION WHEN duplicate_object THEN
        NULL;
      END;
    END IF;
  END LOOP;
END;
$$;

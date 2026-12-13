-- ============================================================================
-- LOOPA — Atomic Wallet Checkouts & LOOPA Resell RPCs (BUG-001 & BUG-004 Fix)
-- ============================================================================

-- 1. Atomic LOOPA Resell Permanent Purchase (prevents RLS block & ensures Solde transfer)
CREATE OR REPLACE FUNCTION public.complete_resell_purchase(p_item_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item public.items%ROWTYPE;
  v_buyer public.profiles%ROWTYPE;
  v_price NUMERIC(12, 2);
  v_owner_net NUMERIC(12, 2);
  v_points INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_item FROM public.items WHERE id = p_item_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Item not found');
  END IF;

  IF v_item.status <> 'available' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Item is no longer available');
  END IF;

  IF NOT v_item.resell_enabled THEN
    RETURN jsonb_build_object('ok', false, 'error', 'LOOPA Resell is not enabled for this item');
  END IF;

  IF v_item.owner_id = auth.uid() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'You cannot purchase your own listing');
  END IF;

  v_price := COALESCE(v_item.resell_price_mad, v_item.retail_value_mad, 0);
  IF v_price <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid resell price');
  END IF;

  SELECT * INTO v_buyer FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Buyer profile not found');
  END IF;

  IF v_buyer.wallet_balance_mad < v_price THEN
    RETURN jsonb_build_object('ok', false, 'error', format('Insufficient wallet Solde (need %s MAD)', v_price));
  END IF;

  v_points := GREATEST(20, ROUND(v_price / 5.0)::INTEGER);
  v_owner_net := ROUND(v_price * 0.85, 2);

  UPDATE public.items
  SET status = 'sold'
  WHERE id = p_item_id;

  UPDATE public.profiles
  SET wallet_balance_mad = ROUND(wallet_balance_mad - v_price, 2),
      loopa_points = loopa_points + v_points,
      purchases_avoided = purchases_avoided + 1,
      co2_saved_kg = co2_saved_kg + 12.0
  WHERE id = auth.uid();

  UPDATE public.profiles
  SET wallet_balance_mad = ROUND(wallet_balance_mad + v_owner_net, 2)
  WHERE id = v_item.owner_id;

  INSERT INTO public.transactions (user_id, type, amount_mad, points_delta, description, status)
  VALUES
    (auth.uid(), 'resell', -v_price, v_points, format('LOOPA Resell permanent purchase: %s', v_item.title), 'completed'),
    (v_item.owner_id, 'payout', v_owner_net, 0, format('LOOPA Resell payout for %s (after 15%% fee)', v_item.title), 'completed');

  INSERT INTO public.notifications (user_id, title, body, type, link)
  VALUES (
    v_item.owner_id,
    format('Sold via LOOPA Resell: "%s"', v_item.title),
    format('Net payout of %s MAD credited to your wallet.', v_owner_net),
    'points',
    '/dashboard?tab=wallet'
  );

  RETURN jsonb_build_object('ok', true, 'price_mad', v_price, 'points_earned', v_points);
END;
$$;

GRANT EXECUTE ON FUNCTION public.complete_resell_purchase(UUID) TO authenticated;

-- 2. Atomic Pack / Membership Plus Wallet Checkout
CREATE OR REPLACE FUNCTION public.activate_pack_with_wallet(
  p_pack_type TEXT,
  p_name TEXT,
  p_price_mad NUMERIC,
  p_included_items JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_existing_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  IF p_pack_type NOT IN ('student', 'creator', 'camping', 'diy', 'membership_plus') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid pack type');
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Profile not found');
  END IF;

  IF v_profile.wallet_balance_mad < p_price_mad THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Insufficient wallet Solde');
  END IF;

  UPDATE public.profiles
  SET wallet_balance_mad = ROUND(wallet_balance_mad - p_price_mad, 2),
      loopa_points = loopa_points + 80,
      membership_tier = CASE WHEN p_pack_type = 'membership_plus' THEN 'plus' ELSE membership_tier END
  WHERE id = auth.uid();

  IF p_pack_type <> 'membership_plus' THEN
    UPDATE public.subscriptions
    SET status = 'paused'
    WHERE user_id = auth.uid()
      AND pack_type <> 'membership_plus'
      AND pack_type <> p_pack_type
      AND status = 'active';
  END IF;

  SELECT id INTO v_existing_id
  FROM public.subscriptions
  WHERE user_id = auth.uid() AND pack_type = p_pack_type
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.subscriptions SET status = 'active' WHERE id = v_existing_id;
  ELSE
    INSERT INTO public.subscriptions (user_id, pack_type, monthly_price_mad, status, included_items)
    VALUES (auth.uid(), p_pack_type, p_price_mad, 'active', p_included_items);
  END IF;

  INSERT INTO public.transactions (user_id, type, amount_mad, points_delta, description, status)
  VALUES (
    auth.uid(),
    'subscription',
    -p_price_mad,
    80,
    format('Paid %s MAD from Wallet for %s', p_price_mad, p_name),
    'completed'
  );

  RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.activate_pack_with_wallet(TEXT, TEXT, NUMERIC, JSONB) TO authenticated;

-- 3. Atomic Booking & Escrow Hold Checkout
CREATE OR REPLACE FUNCTION public.create_booking_with_wallet(
  p_item_id UUID,
  p_start_date DATE,
  p_end_date DATE,
  p_days_count INTEGER,
  p_base_amount_mad NUMERIC,
  p_discount_mad NUMERIC,
  p_delivery_requested BOOLEAN,
  p_delivery_fee_mad NUMERIC,
  p_platform_commission_mad NUMERIC,
  p_deposit_mad NUMERIC,
  p_total_paid_mad NUMERIC,
  p_points_earned INTEGER,
  p_booking_code TEXT,
  p_handover_otp TEXT,
  p_return_otp TEXT,
  p_is_group_rental BOOLEAN,
  p_group_members JSONB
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
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_item FROM public.items WHERE id = p_item_id FOR UPDATE;
  IF NOT FOUND OR v_item.status <> 'available' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Item is not available');
  END IF;

  IF v_item.owner_id = auth.uid() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'You cannot book your own listing');
  END IF;

  IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date < p_start_date THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid booking date range');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE item_id = p_item_id
      AND status NOT IN ('cancelled', 'completed')
      AND daterange(start_date, end_date, '[]') && daterange(p_start_date, p_end_date, '[]')
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Selected dates overlap with an existing booking');
  END IF;

  SELECT * INTO v_renter FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND OR v_renter.wallet_balance_mad < p_total_paid_mad THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Insufficient wallet Solde');
  END IF;

  UPDATE public.profiles
  SET wallet_balance_mad = ROUND(wallet_balance_mad - p_total_paid_mad, 2)
  WHERE id = auth.uid();

  v_status := CASE WHEN v_item.instant_booking THEN 'confirmed' ELSE 'pending' END;

  INSERT INTO public.bookings (
    booking_code, item_id, renter_id, owner_id, start_date, end_date, days_count,
    base_amount_mad, discount_mad, delivery_requested, delivery_fee_mad,
    platform_commission_mad, deposit_mad, total_paid_mad, points_earned, status,
    handover_otp, return_otp, is_group_rental, group_members
  )
  VALUES (
    p_booking_code, p_item_id, auth.uid(), v_item.owner_id, p_start_date, p_end_date, p_days_count,
    p_base_amount_mad, p_discount_mad, p_delivery_requested, p_delivery_fee_mad,
    p_platform_commission_mad, p_deposit_mad, p_total_paid_mad, p_points_earned, v_status,
    p_handover_otp, p_return_otp, p_is_group_rental, p_group_members
  )
  RETURNING id INTO v_booking_id;

  INSERT INTO public.transactions (user_id, booking_id, type, amount_mad, points_delta, description, status)
  VALUES (
    auth.uid(),
    v_booking_id,
    'deposit_hold',
    -p_total_paid_mad,
    0,
    format('Escrow rental & deposit hold for %s (%s)', v_item.title, p_booking_code),
    'held'
  );

  INSERT INTO public.notifications (user_id, title, body, type, link)
  VALUES (
    v_item.owner_id,
    format('New Booking %s', p_booking_code),
    format('%s booked %s (%s -> %s).', COALESCE(NULLIF(v_renter.full_name, ''), 'A renter'), v_item.title, p_start_date, p_end_date),
    'booking',
    format('/dashboard?tab=active-loops&booking=%s', v_booking_id)
  );

  RETURN jsonb_build_object('ok', true, 'booking_id', v_booking_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_booking_with_wallet(UUID, DATE, DATE, INTEGER, NUMERIC, NUMERIC, BOOLEAN, NUMERIC, NUMERIC, NUMERIC, NUMERIC, INTEGER, TEXT, TEXT, TEXT, BOOLEAN, JSONB) TO authenticated;

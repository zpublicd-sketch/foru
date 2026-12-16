-- ============================================================================
-- Migration 019: Early Return Before Deadline (Without Rental Fee Refund)
-- Allows:
--   1. Renters to initiate an early return before the rental deadline while
--      explicitly acknowledging zero rental fee refund (owner keeps 100% of
--      rental earnings; escrow security deposit still unlocks on return check).
--   2. Owners (or Admins) to confirm physical early return receipt directly,
--      freeing item availability immediately and releasing full rental payout
--      to the owner + security deposit back to the renter.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.request_early_return_no_refund(p_booking_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_item_title TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking not found');
  END IF;

  IF auth.uid() <> v_booking.renter_id AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only the renter can request an early return');
  END IF;

  IF v_booking.status NOT IN ('active', 'handover_verified') THEN
    RETURN jsonb_build_object(
      'ok',
      false,
      'error',
      format('Early return is only available during an active rental (current status: "%s")', v_booking.status)
    );
  END IF;

  SELECT title INTO v_item_title FROM public.items WHERE id = v_booking.item_id;

  INSERT INTO public.messages (booking_id, sender_id, receiver_id, content, message_type)
  VALUES (
    p_booking_id,
    auth.uid(),
    v_booking.owner_id,
    format(
      'Early Return Requested (Before Deadline • No Rental Refund): I would like to return "%s" early without any rental fee refund. Return OTP: %s — Please confirm receipt when handed back.',
      COALESCE(v_item_title, 'item'),
      v_booking.return_otp
    ),
    'otp_event'
  );

  INSERT INTO public.notifications (user_id, title, body, type, link)
  VALUES (
    v_booking.owner_id,
    'Early Return Requested (No Rental Refund)',
    format(
      'Renter wants to return %s early (%s) with full rental fee kept by you. Return OTP: %s.',
      COALESCE(v_item_title, 'your item'),
      v_booking.booking_code,
      v_booking.return_otp
    ),
    'booking',
    '/dashboard?tab=active-loops&booking=' || p_booking_id::text
  );

  RETURN jsonb_build_object(
    'ok', true,
    'return_otp', v_booking.return_otp,
    'before_deadline', (CURRENT_DATE <= v_booking.end_date)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_early_return_no_refund(p_booking_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_net_payout NUMERIC(10, 2);
  v_receipt JSONB;
  v_before_deadline BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking not found');
  END IF;

  IF auth.uid() <> v_booking.owner_id AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only the owner or admin can confirm early return receipt');
  END IF;

  IF v_booking.status NOT IN ('active', 'handover_verified', 'return_verified') THEN
    RETURN jsonb_build_object(
      'ok',
      false,
      'error',
      format('Early return confirmation not valid in status "%s"', v_booking.status)
    );
  END IF;

  v_before_deadline := (CURRENT_DATE <= v_booking.end_date);
  -- Owner keeps 100% of net rental payout; 0 MAD rental fee is refunded to renter.
  v_net_payout := GREATEST(0, (v_booking.base_amount_mad - v_booking.discount_mad) - v_booking.platform_commission_mad);
  v_receipt := jsonb_build_object(
    'receipt_no', 'LOOP-' || upper(substring(v_booking.id::text, 1, 8)),
    'verified_at', NOW(),
    'early_return', true,
    'returned_before_deadline', v_before_deadline,
    'rental_refund_mad', 0,
    'gross_rental_mad', (v_booking.base_amount_mad - v_booking.discount_mad),
    'commission_mad', v_booking.platform_commission_mad,
    'owner_payout_mad', v_net_payout,
    'deposit_refunded_mad', v_booking.deposit_mad,
    'points_credited', v_booking.points_earned
  );

  PERFORM set_config('app.bypass_booking_guard', '1', true);
  PERFORM set_config('app.bypass_profile_guard', '1', true);
  PERFORM set_config('app.bypass_item_guard', '1', true);

  UPDATE public.bookings
  SET status = 'completed',
      proof_receipt = v_receipt
  WHERE id = p_booking_id;

  UPDATE public.items
  SET status = 'available'
  WHERE id = v_booking.item_id;

  UPDATE public.profiles
  SET wallet_balance_mad = wallet_balance_mad + v_net_payout,
      loopa_points = loopa_points + GREATEST(40, v_booking.points_earned / 2),
      total_rentals = total_rentals + 1
  WHERE id = v_booking.owner_id;

  UPDATE public.profiles
  SET wallet_balance_mad = wallet_balance_mad + v_booking.deposit_mad,
      loopa_points = loopa_points + v_booking.points_earned,
      total_rentals = total_rentals + 1,
      purchases_avoided = purchases_avoided + 1,
      co2_saved_kg = co2_saved_kg + 12.5
  WHERE id = v_booking.renter_id;

  INSERT INTO public.transactions (user_id, booking_id, type, amount_mad, points_delta, description, status)
  VALUES
    (
      v_booking.owner_id,
      p_booking_id,
      'payout',
      v_net_payout,
      GREATEST(40, v_booking.points_earned / 2),
      'Early return confirmed (before deadline, no rental refund — full owner payout)',
      'completed'
    ),
    (
      v_booking.renter_id,
      p_booking_id,
      'deposit_refund',
      v_booking.deposit_mad,
      v_booking.points_earned,
      'Early return completed (0 MAD rental refund) — Escrow deposit refunded + LOOPA Points',
      'completed'
    );

  INSERT INTO public.messages (booking_id, sender_id, receiver_id, content, message_type)
  VALUES (
    p_booking_id,
    auth.uid(),
    CASE WHEN auth.uid() = v_booking.owner_id THEN v_booking.renter_id ELSE v_booking.owner_id END,
    format(
      'Early Return Confirmed (No Rental Refund): Item returned safely. %s MAD payout released to owner and %s MAD security deposit unlocked to renter.',
      v_net_payout,
      v_booking.deposit_mad
    ),
    'otp_event'
  );

  INSERT INTO public.notifications (user_id, title, body, type, link)
  VALUES
    (
      v_booking.owner_id,
      'Early Return Completed — Full Payout!',
      format('%s MAD (full rental payout) credited to your LOOPA Wallet.', v_net_payout),
      'points',
      '/wallet'
    ),
    (
      v_booking.renter_id,
      'Early Return Completed!',
      format('Early return accepted (0 MAD rental refund). Your %s MAD security deposit was returned & +%s LOOPA Points added.', v_booking.deposit_mad, v_booking.points_earned),
      'points',
      '/wallet'
    );

  RETURN jsonb_build_object('ok', true, 'receipt', v_receipt);
END;
$$;

REVOKE ALL ON FUNCTION public.request_early_return_no_refund(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.confirm_early_return_no_refund(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_early_return_no_refund(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_early_return_no_refund(UUID) TO authenticated;

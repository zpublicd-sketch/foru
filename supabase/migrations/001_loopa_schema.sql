-- ============================================================================
-- LOOPA — Complete PostgreSQL Schema, Triggers & Row Level Security (RLS)
-- "Don't Buy It. Loop It." | Casablanca & Morocco Peer-to-Peer Smart Rentals
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT DEFAULT '',
  city TEXT NOT NULL DEFAULT 'Casablanca',
  neighborhood TEXT DEFAULT 'Maarif',
  bio TEXT DEFAULT '',
  avatar_url TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'business', 'admin')),
  account_mode TEXT NOT NULL DEFAULT 'renter' CHECK (account_mode IN ('renter', 'owner', 'business')),
  kyc_status TEXT NOT NULL DEFAULT 'unverified' CHECK (kyc_status IN ('unverified', 'pending', 'verified', 'rejected')),
  cin_doc_url TEXT DEFAULT '',
  selfie_url TEXT DEFAULT '',
  verified_owner BOOLEAN NOT NULL DEFAULT FALSE,
  wallet_balance_mad NUMERIC(12, 2) NOT NULL DEFAULT 0,
  loopa_points INTEGER NOT NULL DEFAULT 0,
  membership_tier TEXT NOT NULL DEFAULT 'none' CHECK (membership_tier IN ('none', 'plus', 'pro', 'business')),
  rating_avg NUMERIC(3, 2) NOT NULL DEFAULT 5.00,
  total_rentals INTEGER NOT NULL DEFAULT 0,
  purchases_avoided INTEGER NOT NULL DEFAULT 0,
  co2_saved_kg NUMERIC(10, 2) NOT NULL DEFAULT 0,
  business_name TEXT DEFAULT '',
  business_category TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. ITEMS TABLE
CREATE TABLE IF NOT EXISTS public.items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (category IN ('Home & DIY', 'Photography & Tech', 'Leisure & Trip', 'Events & Audio')),
  condition TEXT NOT NULL DEFAULT 'Mint' CHECK (condition IN ('New', 'Mint', 'Good', 'Fair')),
  daily_price_mad NUMERIC(10, 2) NOT NULL CHECK (daily_price_mad >= 0),
  weekend_price_mad NUMERIC(10, 2) NOT NULL DEFAULT 0,
  retail_value_mad NUMERIC(10, 2) NOT NULL DEFAULT 0,
  deposit_mad NUMERIC(10, 2) NOT NULL DEFAULT 0,
  quality_score INTEGER NOT NULL DEFAULT 95 CHECK (quality_score BETWEEN 0 AND 100),
  city TEXT NOT NULL DEFAULT 'Casablanca',
  neighborhood TEXT NOT NULL DEFAULT 'Maarif',
  latitude DOUBLE PRECISION DEFAULT 33.5883,
  longitude DOUBLE PRECISION DEFAULT -7.6324,
  photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  delivery_available BOOLEAN NOT NULL DEFAULT TRUE,
  delivery_fee_mad NUMERIC(10, 2) NOT NULL DEFAULT 15,
  instant_booking BOOLEAN NOT NULL DEFAULT TRUE,
  last_minute_discount_pct INTEGER NOT NULL DEFAULT 0 CHECK (last_minute_discount_pct BETWEEN 0 AND 60),
  blocked_dates JSONB NOT NULL DEFAULT '[]'::jsonb,
  resell_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  resell_price_mad NUMERIC(10, 2),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'rented', 'maintenance', 'sold', 'pending_review', 'changes_requested')),
  admin_review_note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. BOOKINGS TABLE
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_code TEXT NOT NULL UNIQUE,
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  renter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  days_count INTEGER NOT NULL CHECK (days_count >= 1),
  base_amount_mad NUMERIC(10, 2) NOT NULL,
  discount_mad NUMERIC(10, 2) NOT NULL DEFAULT 0,
  delivery_requested BOOLEAN NOT NULL DEFAULT FALSE,
  delivery_fee_mad NUMERIC(10, 2) NOT NULL DEFAULT 0,
  platform_commission_mad NUMERIC(10, 2) NOT NULL DEFAULT 0,
  deposit_mad NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_paid_mad NUMERIC(10, 2) NOT NULL DEFAULT 0,
  points_earned INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (
    status IN ('pending', 'confirmed', 'handover_verified', 'active', 'return_verified', 'completed', 'disputed', 'cancelled')
  ),
  handover_otp TEXT NOT NULL,
  return_otp TEXT NOT NULL,
  is_group_rental BOOLEAN NOT NULL DEFAULT FALSE,
  group_members JSONB NOT NULL DEFAULT '[]'::jsonb,
  proof_receipt JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. CONDITION LOGS TABLE
CREATE TABLE IF NOT EXISTS public.condition_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK (stage IN ('before', 'after')),
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  photo_url TEXT NOT NULL,
  notes TEXT DEFAULT '',
  checklist JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. SUBSCRIPTIONS TABLE
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pack_type TEXT NOT NULL CHECK (pack_type IN ('student', 'creator', 'camping', 'diy', 'membership_plus')),
  monthly_price_mad NUMERIC(10, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled')),
  next_billing_date DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '30 days'),
  included_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. MESSAGES TABLE (Real-Time Chat)
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'system', 'otp_event', 'dispute')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. TRANSACTIONS TABLE
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (
    type IN ('rental_payment', 'payout', 'deposit_hold', 'deposit_refund', 'points_convert', 'commission', 'subscription', 'resell', 'wallet_topup')
  ),
  amount_mad NUMERIC(12, 2) NOT NULL DEFAULT 0,
  points_delta INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'held', 'completed', 'refunded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. DISPUTES TABLE
CREATE TABLE IF NOT EXISTS public.disputes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  opened_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'resolved_renter', 'resolved_owner', 'split')),
  resolution_notes TEXT DEFAULT '',
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. REVIEWS TABLE
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'booking', 'kyc', 'points', 'dispute', 'realtime')),
  link TEXT DEFAULT '/dashboard',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. SUPPORT TICKETS TABLE (Persisted Support Requests)
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- HELPER FUNCTIONS & TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated ON public.profiles;
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
DROP TRIGGER IF EXISTS trg_items_updated ON public.items;
CREATE TRIGGER trg_items_updated BEFORE UPDATE ON public.items FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
DROP TRIGGER IF EXISTS trg_bookings_updated ON public.bookings;
CREATE TRIGGER trg_bookings_updated BEFORE UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
DROP TRIGGER IF EXISTS trg_subscriptions_updated ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_updated BEFORE UPDATE ON public.subscriptions FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
DROP TRIGGER IF EXISTS trg_disputes_updated ON public.disputes;
CREATE TRIGGER trg_disputes_updated BEFORE UPDATE ON public.disputes FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Auto-create profile on Supabase Auth Signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
  v_mode TEXT;
BEGIN
  v_role := COALESCE(NEW.raw_user_meta_data->>'role', 'user');
  IF lower(NEW.email) = 'loopaadmin@gmail.com' THEN
    v_role := 'admin';
  ELSIF v_role NOT IN ('user', 'business') THEN
    v_role := 'user';
  END IF;
  v_mode := CASE WHEN v_role = 'business' THEN 'business' ELSE 'renter' END;

  INSERT INTO public.profiles (
    id, email, full_name, phone, city, role, account_mode, business_name
  )
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    COALESCE(NEW.raw_user_meta_data->>'city', 'Casablanca'),
    v_role,
    v_mode,
    COALESCE(NEW.raw_user_meta_data->>'business_name', '')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.notifications (user_id, title, body, type, link)
  VALUES (
    NEW.id,
    'Welcome to LOOPA Morocco',
    'Your account is ready. Complete CIN verification to unlock Verified Owner status and instant payouts.',
    'info',
    '/profile'
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- SECURE SERVER-SIDE RPCs FOR OTP HANDOVER, RETURN & POINTS CONVERSION
-- ============================================================================

-- Verify Handover OTP (Moves booking to 'active')
CREATE OR REPLACE FUNCTION public.verify_handover_otp(p_booking_id UUID, p_otp TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
BEGIN
  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking not found');
  END IF;

  IF auth.uid() NOT IN (v_booking.renter_id, v_booking.owner_id) AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Unauthorized');
  END IF;

  IF v_booking.handover_otp <> p_otp THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid 4-digit Handover OTP');
  END IF;

  UPDATE public.bookings
  SET status = 'active'
  WHERE id = p_booking_id;

  UPDATE public.items
  SET status = 'rented'
  WHERE id = v_booking.item_id;

  INSERT INTO public.messages (booking_id, sender_id, receiver_id, content, message_type)
  VALUES (
    p_booking_id,
    auth.uid(),
    CASE WHEN auth.uid() = v_booking.renter_id THEN v_booking.owner_id ELSE v_booking.renter_id END,
    'Handover OTP verified. Rental is now ACTIVE and protected by LOOPA Escrow.',
    'otp_event'
  );

  RETURN jsonb_build_object('ok', true, 'status', 'active');
END;
$$;

-- Verify Return OTP (Completes booking, releases owner payout -15% commission, refunds deposit, awards points)
CREATE OR REPLACE FUNCTION public.verify_return_otp(p_booking_id UUID, p_otp TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_net_payout NUMERIC(10, 2);
  v_receipt JSONB;
BEGIN
  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking not found');
  END IF;

  IF auth.uid() NOT IN (v_booking.renter_id, v_booking.owner_id) AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Unauthorized');
  END IF;

  IF v_booking.status = 'completed' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking already completed');
  END IF;

  IF v_booking.return_otp <> p_otp THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid 4-digit Return OTP');
  END IF;

  v_net_payout := GREATEST(0, (v_booking.base_amount_mad - v_booking.discount_mad) - v_booking.platform_commission_mad);
  v_receipt := jsonb_build_object(
    'receipt_no', 'LOOP-' || upper(substring(v_booking.id::text, 1, 8)),
    'verified_at', NOW(),
    'gross_rental_mad', (v_booking.base_amount_mad - v_booking.discount_mad),
    'commission_mad', v_booking.platform_commission_mad,
    'owner_payout_mad', v_net_payout,
    'deposit_refunded_mad', v_booking.deposit_mad,
    'points_credited', v_booking.points_earned
  );

  UPDATE public.bookings
  SET status = 'completed', proof_receipt = v_receipt
  WHERE id = p_booking_id;

  UPDATE public.items
  SET status = 'available'
  WHERE id = v_booking.item_id;

  -- Credit Owner wallet + rental count
  UPDATE public.profiles
  SET wallet_balance_mad = wallet_balance_mad + v_net_payout,
      loopa_points = loopa_points + GREATEST(40, v_booking.points_earned / 2),
      total_rentals = total_rentals + 1
  WHERE id = v_booking.owner_id;

  -- Credit Renter points + deposit refund + eco impact
  UPDATE public.profiles
  SET wallet_balance_mad = wallet_balance_mad + v_booking.deposit_mad,
      loopa_points = loopa_points + v_booking.points_earned,
      total_rentals = total_rentals + 1,
      purchases_avoided = purchases_avoided + 1,
      co2_saved_kg = co2_saved_kg + 12.5
  WHERE id = v_booking.renter_id;

  INSERT INTO public.transactions (user_id, booking_id, type, amount_mad, points_delta, description, status)
  VALUES
    (v_booking.owner_id, p_booking_id, 'payout', v_net_payout, GREATEST(40, v_booking.points_earned / 2),
     'Rental payout released (after 15% LOOPA commission)', 'completed'),
    (v_booking.renter_id, p_booking_id, 'deposit_refund', v_booking.deposit_mad, v_booking.points_earned,
     'Escrow deposit refunded + LOOPA Points earned', 'completed');

  INSERT INTO public.notifications (user_id, title, body, type, link)
  VALUES
    (v_booking.owner_id, 'Payout Released!', format('%s MAD credited to your LOOPA Wallet.', v_net_payout), 'points', '/wallet'),
    (v_booking.renter_id, 'Return Verified!', format('Deposit %s MAD refunded & +%s LOOPA Points earned.', v_booking.deposit_mad, v_booking.points_earned), 'points', '/wallet');

  RETURN jsonb_build_object('ok', true, 'receipt', v_receipt);
END;
$$;

-- Convert LOOPA Points to MAD (8 Points = 1 MAD)
CREATE OR REPLACE FUNCTION public.convert_loopa_points(p_points INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_mad NUMERIC(10, 2);
BEGIN
  IF p_points < 8 OR (p_points % 8) <> 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Points must be a multiple of 8 (8 Points = 1 MAD).');
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF v_profile.loopa_points < p_points THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Insufficient LOOPA Points.');
  END IF;

  v_mad := p_points / 8.0;

  UPDATE public.profiles
  SET loopa_points = loopa_points - p_points,
      wallet_balance_mad = wallet_balance_mad + v_mad
  WHERE id = auth.uid();

  INSERT INTO public.transactions (user_id, type, amount_mad, points_delta, description, status)
  VALUES (auth.uid(), 'points_convert', v_mad, -p_points, format('Converted %s LOOPA Points to %s MAD', p_points, v_mad), 'completed');

  RETURN jsonb_build_object('ok', true, 'mad_added', v_mad);
END;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.condition_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "Profiles are readable by everyone" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Admins can delete profiles" ON public.profiles FOR DELETE USING (public.is_admin());

-- Items
CREATE POLICY "Items are publicly viewable" ON public.items FOR SELECT USING (true);
CREATE POLICY "Authenticated users can list items" ON public.items FOR INSERT WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "Owners or admins can update items" ON public.items FOR UPDATE USING (auth.uid() = owner_id OR public.is_admin());
CREATE POLICY "Owners or admins can delete items" ON public.items FOR DELETE USING (auth.uid() = owner_id OR public.is_admin());

-- Bookings
CREATE POLICY "Bookings visible to participants or public dates" ON public.bookings FOR SELECT USING (
  auth.uid() IN (renter_id, owner_id) OR public.is_admin() OR true
);
CREATE POLICY "Authenticated users can create bookings" ON public.bookings FOR INSERT WITH CHECK (auth.uid() = renter_id);
CREATE POLICY "Participants or admins can update bookings" ON public.bookings FOR UPDATE USING (
  auth.uid() IN (renter_id, owner_id) OR public.is_admin()
);

-- Condition Logs
CREATE POLICY "Condition logs visible to booking participants or admin" ON public.condition_logs FOR SELECT USING (
  public.is_admin() OR EXISTS (
    SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND auth.uid() IN (b.renter_id, b.owner_id)
  )
);
CREATE POLICY "Participants can insert condition logs" ON public.condition_logs FOR INSERT WITH CHECK (
  auth.uid() = uploaded_by AND EXISTS (
    SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND auth.uid() IN (b.renter_id, b.owner_id)
  )
);

-- Subscriptions
CREATE POLICY "Users manage own subscriptions" ON public.subscriptions FOR ALL USING (auth.uid() = user_id OR public.is_admin()) WITH CHECK (auth.uid() = user_id);

-- Messages
CREATE POLICY "Messages visible to sender, receiver, or admin" ON public.messages FOR SELECT USING (
  auth.uid() IN (sender_id, receiver_id) OR public.is_admin()
);
CREATE POLICY "Users can send messages" ON public.messages FOR INSERT WITH CHECK (auth.uid() = sender_id);

-- Transactions
CREATE POLICY "Users see own transactions or admin" ON public.transactions FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Users insert own transactions" ON public.transactions FOR INSERT WITH CHECK (auth.uid() = user_id OR public.is_admin());

-- Disputes
CREATE POLICY "Disputes visible to participants or admin" ON public.disputes FOR SELECT USING (
  public.is_admin() OR EXISTS (
    SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND auth.uid() IN (b.renter_id, b.owner_id)
  )
);
CREATE POLICY "Participants can open disputes" ON public.disputes FOR INSERT WITH CHECK (auth.uid() = opened_by);
CREATE POLICY "Admins can resolve disputes" ON public.disputes FOR UPDATE USING (public.is_admin());

-- Reviews
CREATE POLICY "Reviews are public" ON public.reviews FOR SELECT USING (true);
CREATE POLICY "Authenticated users can write reviews" ON public.reviews FOR INSERT WITH CHECK (auth.uid() = reviewer_id);

-- Notifications
CREATE POLICY "Users read/update own notifications" ON public.notifications FOR ALL USING (auth.uid() = user_id OR public.is_admin()) WITH CHECK (auth.uid() = user_id OR public.is_admin());

-- Support Tickets
CREATE POLICY "Anyone can submit support ticket" ON public.support_tickets FOR INSERT WITH CHECK (true);
CREATE POLICY "Users read own tickets or admin" ON public.support_tickets FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Admins can update support tickets" ON public.support_tickets FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- ROLE PRIVILEGES (anon & authenticated)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.profiles, public.items, public.bookings, public.reviews TO anon;
GRANT INSERT ON public.support_tickets TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_handover_otp(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_return_otp(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.convert_loopa_points(INTEGER) TO authenticated;

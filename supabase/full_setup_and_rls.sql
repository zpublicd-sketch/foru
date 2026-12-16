-- ============================================================================
-- LOOPA — Complete Idempotent Database Setup, Storage & Production RLS
-- Paste & run this single file once in Supabase Dashboard -> SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- 1. CORE TABLES
-- ============================================================================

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
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended')),
  suspension_reason TEXT DEFAULT '',
  profile_edit_note TEXT DEFAULT '',
  kyc_status TEXT NOT NULL DEFAULT 'unverified' CHECK (kyc_status IN ('unverified', 'pending', 'approved', 'verified', 'rejected')),
  kyc_rejection_reason TEXT DEFAULT '',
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

-- Ensure new profile columns & constraints exist if table pre-existed
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS suspension_reason TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS profile_edit_note TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS kyc_rejection_reason TEXT DEFAULT '';
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_account_status_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_account_status_check CHECK (account_status IN ('active', 'suspended'));
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_kyc_status_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_kyc_status_check CHECK (kyc_status IN ('none', 'unverified', 'pending', 'approved', 'verified', 'rejected'));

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
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'rented', 'maintenance', 'sold', 'pending_review', 'changes_requested', 'under_review', 'rejected', 'reported')),
  admin_review_note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.items ADD COLUMN IF NOT EXISTS admin_review_note TEXT DEFAULT '';
ALTER TABLE public.items ALTER COLUMN delivery_fee_mad SET DEFAULT 15;
ALTER TABLE public.items ALTER COLUMN status SET DEFAULT 'available';
ALTER TABLE public.items DROP CONSTRAINT IF EXISTS items_status_check;
ALTER TABLE public.items
  ADD CONSTRAINT items_status_check CHECK (
    status IN ('available', 'rented', 'maintenance', 'sold', 'pending_review', 'changes_requested', 'under_review', 'rejected', 'reported')
  );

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

CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  kind TEXT NOT NULL DEFAULT 'booking' CHECK (kind IN ('booking', 'admin_support', 'direct')),
  booking_id UUID UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  participant_a UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  participant_b UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_admin_thread BOOLEAN NOT NULL DEFAULT FALSE,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_message_content TEXT NOT NULL DEFAULT '',
  last_message_sender_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID REFERENCES public.conversations(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'system', 'otp_event', 'dispute', 'admin')),
  attachment_url TEXT DEFAULT '',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  admin_is_read BOOLEAN NOT NULL DEFAULT FALSE,
  admin_read_at TIMESTAMPTZ,
  user_is_read BOOLEAN NOT NULL DEFAULT FALSE,
  user_read_at TIMESTAMPTZ,
  is_admin_message BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Upgrade pre-existing messages & conversations tables safely
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS last_message_content TEXT NOT NULL DEFAULT '';
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS last_message_sender_id UUID;
ALTER TABLE public.messages ALTER COLUMN booking_id DROP NOT NULL;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS conversation_id UUID REFERENCES public.conversations(id) ON DELETE CASCADE;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS attachment_url TEXT DEFAULT '';
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS admin_is_read BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS admin_read_at TIMESTAMPTZ;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS user_is_read BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS user_read_at TIMESTAMPTZ;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS is_admin_message BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_message_type_check;
ALTER TABLE public.messages
  ADD CONSTRAINT messages_message_type_check CHECK (message_type IN ('text', 'system', 'otp_event', 'dispute', 'admin'));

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
      'wallet_topup'
    )
  );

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

CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID REFERENCES public.bookings(id) ON DELETE CASCADE,
  item_id UUID REFERENCES public.items(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  review_type TEXT NOT NULL DEFAULT 'booking' CHECK (review_type IN ('booking', 'item', 'profile')),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.reviews ALTER COLUMN booking_id DROP NOT NULL;
ALTER TABLE public.reviews ALTER COLUMN item_id DROP NOT NULL;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS review_type TEXT NOT NULL DEFAULT 'booking';
ALTER TABLE public.reviews DROP CONSTRAINT IF EXISTS reviews_review_type_check;
ALTER TABLE public.reviews
  ADD CONSTRAINT reviews_review_type_check CHECK (review_type IN ('booking', 'item', 'profile'));

CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('item', 'profile', 'booking')),
  target_item_id UUID REFERENCES public.items(id) ON DELETE CASCADE,
  target_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  resolution_note TEXT DEFAULT '',
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.favorites (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, item_id)
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'booking', 'kyc', 'points', 'dispute', 'realtime', 'edit_request', 'review', 'chat', 'moderation')),
  link TEXT DEFAULT '/dashboard',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check CHECK (
    type IN ('info', 'booking', 'kyc', 'points', 'dispute', 'realtime', 'edit_request', 'review', 'chat', 'moderation')
  );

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

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  admin_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  admin_email TEXT DEFAULT '',
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.site_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  maintenance_message_en TEXT NOT NULL DEFAULT 'LOOPA is undergoing scheduled maintenance to bring you an even smoother rental experience. We will be back shortly.',
  maintenance_message_fr TEXT NOT NULL DEFAULT 'LOOPA effectue une maintenance planifiée pour améliorer votre expérience. Nous serons de retour très bientôt.',
  maintenance_message_ar TEXT NOT NULL DEFAULT 'تخضع منصة LOOPA حالياً لصيانة مجدولة لتقديم تجربة أفضل. سنعود للعمل قريباً.',
  estimated_return TEXT DEFAULT '',
  whatsapp_number TEXT NOT NULL DEFAULT '+212600000000',
  whatsapp_default_message TEXT NOT NULL DEFAULT '',
  ai_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS whatsapp_number TEXT NOT NULL DEFAULT '+212600000000';
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS whatsapp_default_message TEXT NOT NULL DEFAULT '';
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS ai_enabled BOOLEAN NOT NULL DEFAULT TRUE;

INSERT INTO public.site_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 2. SAFE PUBLIC VIEW (Exposes Only Non-Sensitive Owner/Reviewer Columns)
-- ============================================================================

DROP VIEW IF EXISTS public.public_profiles CASCADE;
CREATE VIEW public.public_profiles AS
SELECT
  id,
  full_name,
  avatar_url,
  city,
  neighborhood,
  bio,
  verified_owner,
  rating_avg,
  total_rentals,
  role,
  business_name,
  business_category,
  created_at,
  account_status
FROM public.profiles;

-- ============================================================================
-- 3. HELPER FUNCTIONS, TRIGGERS & ADMIN SETUP
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_account()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT account_status = 'active' FROM public.profiles WHERE id = auth.uid()),
    TRUE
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
DROP TRIGGER IF EXISTS trg_reports_updated ON public.reports;
CREATE TRIGGER trg_reports_updated BEFORE UPDATE ON public.reports FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
DROP TRIGGER IF EXISTS trg_site_settings_updated ON public.site_settings;
CREATE TRIGGER trg_site_settings_updated BEFORE UPDATE ON public.site_settings FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Strict Admin Privacy Rule for Chat Messages:
-- Never allow read receipts (is_read / read_at) on Admin threads or messages involving an Admin!
CREATE OR REPLACE FUNCTION public.enforce_message_admin_privacy()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_conv_admin BOOLEAN := FALSE;
  v_sender_admin BOOLEAN := FALSE;
  v_receiver_admin BOOLEAN := FALSE;
BEGIN
  IF NEW.conversation_id IS NOT NULL THEN
    SELECT COALESCE(c.is_admin_thread, FALSE)
    INTO v_conv_admin
    FROM public.conversations c
    WHERE c.id = NEW.conversation_id;
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.sender_id AND role = 'admin') INTO v_sender_admin;
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.receiver_id AND role = 'admin') INTO v_receiver_admin;

  IF v_conv_admin OR v_sender_admin OR v_receiver_admin OR NEW.message_type = 'admin' THEN
    NEW.is_admin_message := TRUE;
    NEW.is_read := FALSE;
    NEW.read_at := NULL;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF v_sender_admin THEN
      NEW.admin_is_read := TRUE;
      NEW.admin_read_at := COALESCE(NEW.admin_read_at, NOW());
    END IF;

    IF NEW.conversation_id IS NOT NULL THEN
      UPDATE public.conversations
      SET
        last_message_at = COALESCE(NEW.created_at, NOW()),
        last_message_content = CASE
          WHEN left(NEW.content, 5) = '[IMG]' THEN '[IMG]'
          ELSE left(trim(NEW.content), 200)
        END,
        last_message_sender_id = NEW.sender_id
      WHERE id = NEW.conversation_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_messages_admin_privacy ON public.messages;
CREATE TRIGGER trg_messages_admin_privacy
  BEFORE INSERT OR UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_message_admin_privacy();

-- Automatically recalculate profile rating_avg when reviews are added/changed/deleted
CREATE OR REPLACE FUNCTION public.sync_profile_rating_avg()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target UUID;
  v_avg NUMERIC(3, 2);
  v_rev_full_name TEXT := '';
  v_rev_business_name TEXT := '';
  v_rev_email TEXT := '';
  v_rev_avatar TEXT := '';
  v_reviewer_name TEXT := 'A LOOPA member';
  v_item_title TEXT := '';
  v_review_target TEXT := 'profile';
  v_target_url TEXT := '';
  v_title TEXT := '';
  v_body TEXT := '';
  v_comment TEXT := '';
BEGIN
  v_target := COALESCE(NEW.reviewee_id, OLD.reviewee_id);
  IF v_target IS NOT NULL THEN
    SELECT COALESCE(ROUND(AVG(rating)::numeric, 2), 5.00)
    INTO v_avg
    FROM public.reviews
    WHERE reviewee_id = v_target;

    PERFORM set_config('app.bypass_profile_guard', '1', true);
    UPDATE public.profiles SET rating_avg = v_avg WHERE id = v_target;
  END IF;

  IF TG_OP = 'INSERT' AND NEW.reviewee_id IS NOT NULL AND NEW.reviewee_id <> NEW.reviewer_id THEN
    SELECT
      COALESCE(full_name, ''),
      COALESCE(business_name, ''),
      COALESCE(email, ''),
      COALESCE(avatar_url, '')
    INTO
      v_rev_full_name,
      v_rev_business_name,
      v_rev_email,
      v_rev_avatar
    FROM public.profiles
    WHERE id = NEW.reviewer_id;

    v_reviewer_name := COALESCE(
      NULLIF(trim(v_rev_full_name), ''),
      NULLIF(trim(v_rev_business_name), ''),
      NULLIF(split_part(trim(v_rev_email), '@', 1), ''),
      'A LOOPA member'
    );

    IF NEW.item_id IS NOT NULL THEN
      SELECT COALESCE(title, '') INTO v_item_title FROM public.items WHERE id = NEW.item_id;
    END IF;

    IF COALESCE(NEW.review_type, 'booking') = 'profile' OR NEW.item_id IS NULL THEN
      v_review_target := 'profile';
      v_target_url := format('/owners/%s', NEW.reviewee_id);
      v_title := format('%s left a %s★ review on your profile', v_reviewer_name, NEW.rating);
    ELSE
      v_review_target := 'item';
      v_target_url := format('/items/%s', NEW.item_id);
      v_title := format(
        '%s left a %s★ review on "%s"',
        v_reviewer_name,
        NEW.rating,
        COALESCE(NULLIF(trim(left(v_item_title, 45)), ''), 'your listing')
      );
    END IF;

    v_comment := left(trim(COALESCE(NEW.comment, '')), 120);
    v_body := CASE
      WHEN v_comment <> '' THEN format('"%s"', v_comment)
      WHEN v_review_target = 'profile' THEN 'New rating added to your LOOPA owner profile.'
      ELSE format('Rated your listing "%s".', COALESCE(NULLIF(trim(left(v_item_title, 60)), ''), 'item'))
    END;

    BEGIN
      INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
      VALUES (
        NEW.reviewee_id,
        v_title,
        v_body,
        v_body,
        'review',
        v_target_url,
        v_target_url,
        jsonb_build_object(
          'review_id', NEW.id,
          'review_target', v_review_target,
          'rating', NEW.rating,
          'reviewer_id', NEW.reviewer_id,
          'reviewer_name', v_reviewer_name,
          'reviewer_avatar_url', v_rev_avatar,
          'item_id', NEW.item_id,
          'item_title', v_item_title,
          'comment', v_comment
        )
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_reviews_sync_rating ON public.reviews;
CREATE TRIGGER trg_reviews_sync_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_rating_avg();

-- Notify receiver on direct / admin / booking message insert cleanly (sender-aware & deep-linked)
CREATE OR REPLACE FUNCTION public.notify_on_message_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender_full_name TEXT := '';
  v_sender_business_name TEXT := '';
  v_sender_email TEXT := '';
  v_sender_avatar TEXT := '';
  v_sender_role TEXT := 'user';
  v_receiver_role TEXT := 'user';
  v_sender_is_admin BOOLEAN := FALSE;
  v_receiver_is_admin BOOLEAN := FALSE;
  v_sender_name TEXT := 'LOOPA Member';
  v_preview TEXT := '';
  v_title TEXT := '';
  v_target_url TEXT := '/dashboard?tab=messages';
BEGIN
  IF NEW.receiver_id IS NOT NULL AND NEW.receiver_id <> NEW.sender_id THEN
    SELECT
      COALESCE(full_name, ''),
      COALESCE(business_name, ''),
      COALESCE(email, ''),
      COALESCE(avatar_url, ''),
      COALESCE(role, 'user')
    INTO
      v_sender_full_name,
      v_sender_business_name,
      v_sender_email,
      v_sender_avatar,
      v_sender_role
    FROM public.profiles
    WHERE id = NEW.sender_id;

    SELECT COALESCE(role, 'user')
    INTO v_receiver_role
    FROM public.profiles
    WHERE id = NEW.receiver_id;

    v_sender_is_admin := (v_sender_role = 'admin');
    v_receiver_is_admin := (v_receiver_role = 'admin');

    IF v_sender_is_admin THEN
      v_sender_name := 'LOOPA Support';
      v_title := 'Message from LOOPA Support';
    ELSE
      v_sender_name := COALESCE(
        NULLIF(trim(v_sender_full_name), ''),
        NULLIF(trim(v_sender_business_name), ''),
        NULLIF(split_part(trim(v_sender_email), '@', 1), ''),
        'LOOPA Member'
      );
      v_title := format('%s sent you a message', v_sender_name);
    END IF;

    v_preview := CASE
      WHEN left(COALESCE(NEW.content, ''), 5) = '[IMG]' THEN 'Sent an image attachment'
      ELSE left(trim(COALESCE(NEW.content, '')), 120)
    END;

    IF v_receiver_is_admin THEN
      v_target_url := format(
        '/admin?tab=chat&user=%s%s',
        NEW.sender_id,
        CASE WHEN NEW.conversation_id IS NOT NULL THEN format('&conv=%s', NEW.conversation_id) ELSE '' END
      );
    ELSE
      v_target_url := format(
        '/dashboard?tab=messages%s',
        CASE WHEN NEW.conversation_id IS NOT NULL THEN format('&conv=%s', NEW.conversation_id) ELSE '' END
      );
    END IF;

    BEGIN
      INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
      VALUES (
        NEW.receiver_id,
        v_title,
        v_preview,
        v_preview,
        'chat',
        v_target_url,
        v_target_url,
        jsonb_build_object(
          'sender_id', NEW.sender_id,
          'sender_name', v_sender_name,
          'sender_avatar_url', v_sender_avatar,
          'conversation_id', NEW.conversation_id,
          'booking_id', NEW.booking_id,
          'message_id', NEW.id,
          'message_preview', v_preview,
          'is_sender_admin', v_sender_is_admin
        )
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_messages_notify ON public.messages;
CREATE TRIGGER trg_messages_notify
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_message_insert();

-- Auto-create profile on Supabase Auth Signup (loopaAdmin@gmail.com promoted automatically)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
  v_mode TEXT;
  v_full_name TEXT;
  v_avatar_url TEXT;
BEGIN
  v_role := COALESCE(NEW.raw_user_meta_data->>'role', 'user');
  IF lower(NEW.email) = 'loopaadmin@gmail.com' THEN
    v_role := 'admin';
  ELSIF v_role NOT IN ('user', 'business') THEN
    v_role := 'user';
  END IF;
  v_mode := CASE WHEN v_role = 'business' THEN 'business' ELSE 'renter' END;

  v_full_name := COALESCE(
    NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
    NULLIF(NEW.raw_user_meta_data->>'name', ''),
    split_part(NEW.email, '@', 1)
  );
  v_avatar_url := COALESCE(
    NULLIF(NEW.raw_user_meta_data->>'avatar_url', ''),
    NULLIF(NEW.raw_user_meta_data->>'picture', ''),
    ''
  );

  INSERT INTO public.profiles (
    id, email, full_name, avatar_url, phone, city, role, account_mode, business_name, verified_owner, kyc_status
  )
  VALUES (
    NEW.id,
    NEW.email,
    v_full_name,
    v_avatar_url,
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    COALESCE(NEW.raw_user_meta_data->>'city', 'Casablanca'),
    v_role,
    v_mode,
    COALESCE(NEW.raw_user_meta_data->>'business_name', ''),
    CASE WHEN lower(NEW.email) = 'loopaadmin@gmail.com' THEN TRUE ELSE FALSE END,
    CASE WHEN lower(NEW.email) = 'loopaadmin@gmail.com' THEN 'approved' ELSE 'unverified' END
  )
  ON CONFLICT (id) DO UPDATE
  SET role = CASE WHEN lower(EXCLUDED.email) = 'loopaadmin@gmail.com' THEN 'admin' ELSE public.profiles.role END,
      full_name = CASE WHEN COALESCE(public.profiles.full_name, '') = '' THEN EXCLUDED.full_name ELSE public.profiles.full_name END,
      avatar_url = CASE WHEN COALESCE(public.profiles.avatar_url, '') = '' THEN EXCLUDED.avatar_url ELSE public.profiles.avatar_url END;

  BEGIN
    INSERT INTO public.notifications (user_id, title, body, type, link)
    VALUES (
      NEW.id,
      'Welcome to LOOPA Morocco',
      'Your account is ready. Complete CIN verification to unlock Verified Owner status and instant payouts.',
      'info',
      '/verify'
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill any pre-existing auth.users into public.profiles
INSERT INTO public.profiles (id, email, full_name, phone, city, role, account_mode, business_name, verified_owner, kyc_status)
SELECT
  u.id,
  u.email,
  COALESCE(NULLIF(u.raw_user_meta_data->>'full_name', ''), split_part(u.email, '@', 1)),
  COALESCE(u.raw_user_meta_data->>'phone', ''),
  COALESCE(NULLIF(u.raw_user_meta_data->>'city', ''), 'Casablanca'),
  CASE
    WHEN lower(u.email) = 'loopaadmin@gmail.com' THEN 'admin'
    WHEN u.raw_user_meta_data->>'role' = 'business' THEN 'business'
    ELSE 'user'
  END,
  CASE WHEN u.raw_user_meta_data->>'role' = 'business' THEN 'business' ELSE 'renter' END,
  COALESCE(u.raw_user_meta_data->>'business_name', ''),
  CASE WHEN lower(u.email) = 'loopaadmin@gmail.com' THEN TRUE ELSE FALSE END,
  CASE WHEN lower(u.email) = 'loopaadmin@gmail.com' THEN 'approved' ELSE 'unverified' END
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

UPDATE public.profiles
SET role = 'admin', verified_owner = TRUE
WHERE lower(email) = 'loopaadmin@gmail.com';

-- ============================================================================
-- 4. SECURE SERVER-SIDE RPCs
-- ============================================================================

-- Public calendar availability (returns dates & status only — NO OTPs, NO PII)
CREATE OR REPLACE FUNCTION public.get_item_booked_dates(p_item_id UUID)
RETURNS TABLE (
  start_date DATE,
  end_date DATE,
  status TEXT
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT b.start_date, b.end_date, b.status
  FROM public.bookings b
  WHERE b.item_id = p_item_id
    AND b.status NOT IN ('cancelled', 'completed');
$$;

-- Get or create a direct/admin/booking conversation cleanly
CREATE OR REPLACE FUNCTION public.get_or_create_conversation(
  p_other_user_id UUID,
  p_booking_id UUID DEFAULT NULL,
  p_is_admin_thread BOOLEAN DEFAULT FALSE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_conv_id UUID;
  v_a UUID;
  v_b UUID;
  v_admin_flag BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_booking_id IS NOT NULL THEN
    SELECT id INTO v_conv_id FROM public.conversations WHERE booking_id = p_booking_id LIMIT 1;
    IF v_conv_id IS NOT NULL THEN
      RETURN v_conv_id;
    END IF;
    INSERT INTO public.conversations (kind, booking_id, participant_a, participant_b, is_admin_thread)
    VALUES ('booking', p_booking_id, auth.uid(), p_other_user_id, FALSE)
    ON CONFLICT (booking_id) DO UPDATE SET last_message_at = public.conversations.last_message_at
    RETURNING id INTO v_conv_id;
    RETURN v_conv_id;
  END IF;

  v_a := LEAST(auth.uid(), p_other_user_id);
  v_b := GREATEST(auth.uid(), p_other_user_id);
  v_admin_flag := p_is_admin_thread
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = p_other_user_id AND role = 'admin');

  SELECT id INTO v_conv_id
  FROM public.conversations
  WHERE booking_id IS NULL
    AND participant_a = v_a
    AND participant_b = v_b
    AND is_admin_thread = v_admin_flag
  LIMIT 1;

  IF v_conv_id IS NOT NULL THEN
    RETURN v_conv_id;
  END IF;

  INSERT INTO public.conversations (kind, participant_a, participant_b, is_admin_thread)
  VALUES (
    CASE WHEN v_admin_flag THEN 'admin_support' ELSE 'direct' END,
    v_a,
    v_b,
    v_admin_flag
  )
  RETURNING id INTO v_conv_id;

  RETURN v_conv_id;
END;
$$;

-- Mark regular user-to-user messages as read (STRICT ADMIN PRIVACY: never marks admin messages/threads as read)
CREATE OR REPLACE FUNCTION public.mark_messages_read(
  p_booking_id UUID DEFAULT NULL,
  p_conversation_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN 0;
  END IF;

  -- Admins operate in Stealth Read Mode: NEVER send read receipts to users
  IF public.is_admin() THEN
    RETURN 0;
  END IF;

  UPDATE public.messages m
  SET is_read = TRUE,
      read_at = NOW()
  WHERE m.receiver_id = auth.uid()
    AND m.is_read = FALSE
    AND m.is_admin_message = FALSE
    AND (
      (p_conversation_id IS NOT NULL AND m.conversation_id = p_conversation_id)
      OR (p_booking_id IS NOT NULL AND m.booking_id = p_booking_id)
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = m.conversation_id AND c.is_admin_thread = TRUE
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = m.sender_id AND p.role = 'admin'
    );

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- Submit Item or Profile Report to Admin Queue + notify Admins
CREATE OR REPLACE FUNCTION public.submit_report(
  p_target_type TEXT,
  p_target_item_id UUID DEFAULT NULL,
  p_target_user_id UUID DEFAULT NULL,
  p_reason TEXT DEFAULT '',
  p_description TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_report_id UUID;
  v_admin RECORD;
  v_subject_title TEXT := 'Platform Entity';
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  IF NOT public.is_active_account() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Suspended accounts cannot submit reports');
  END IF;

  IF p_target_type NOT IN ('item', 'profile', 'booking') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid report target');
  END IF;

  IF p_target_type = 'item' AND p_target_item_id IS NOT NULL THEN
    SELECT title INTO v_subject_title FROM public.items WHERE id = p_target_item_id;
  ELSIF p_target_type = 'profile' AND p_target_user_id IS NOT NULL THEN
    SELECT COALESCE(NULLIF(full_name, ''), email) INTO v_subject_title FROM public.profiles WHERE id = p_target_user_id;
  END IF;

  INSERT INTO public.reports (reporter_id, target_type, target_item_id, target_user_id, reason, description, status)
  VALUES (auth.uid(), p_target_type, p_target_item_id, p_target_user_id, p_reason, COALESCE(p_description, ''), 'open')
  RETURNING id INTO v_report_id;

  FOR v_admin IN SELECT id FROM public.profiles WHERE role = 'admin'
  LOOP
    INSERT INTO public.notifications (user_id, title, body, type, link)
    VALUES (
      v_admin.id,
      format('New %s Report: %s', initcap(p_target_type), COALESCE(v_subject_title, p_target_type)),
      format('Reason: %s — Review in Admin Moderation.', p_reason),
      'moderation',
      '/admin'
    );
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'report_id', v_report_id);
END;
$$;

-- Legacy-compatible Report Item RPC (writes to BOTH reports table & support_tickets + notifies admins)
CREATE OR REPLACE FUNCTION public.report_item_to_admin(p_item_id UUID, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item public.items%ROWTYPE;
  v_reporter_email TEXT;
  v_res JSONB;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_item FROM public.items WHERE id = p_item_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Item not found');
  END IF;

  SELECT email INTO v_reporter_email FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.support_tickets (user_id, email, subject, category, message, status)
  VALUES (
    auth.uid(),
    COALESCE(v_reporter_email, 'user@loopa.ma'),
    'REPORT:' || p_item_id::text,
    'Item Report',
    format('Reported "%s": %s', v_item.title, p_reason),
    'open'
  );

  v_res := public.submit_report('item', p_item_id, v_item.owner_id, p_reason, '');
  RETURN v_res;
END;
$$;

CREATE OR REPLACE FUNCTION public.check_item_has_open_report(p_item_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.reports
    WHERE target_item_id = p_item_id
      AND status IN ('open', 'reviewing')
  )
  OR EXISTS (
    SELECT 1
    FROM public.support_tickets
    WHERE subject = 'REPORT:' || p_item_id::text
      AND status IN ('open', 'in_progress')
  );
$$;

-- Security Triggers: Lock sensitive columns against direct PostgREST tampering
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

DROP TRIGGER IF EXISTS trg_profiles_update_security ON public.profiles;
CREATE TRIGGER trg_profiles_update_security
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_update_security();

CREATE OR REPLACE FUNCTION public.enforce_booking_update_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('app.bypass_booking_guard', true) = '1'
     OR public.is_admin()
     OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.booking_code IS DISTINCT FROM OLD.booking_code
     OR NEW.item_id IS DISTINCT FROM OLD.item_id
     OR NEW.renter_id IS DISTINCT FROM OLD.renter_id
     OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
     OR NEW.start_date IS DISTINCT FROM OLD.start_date
     OR NEW.end_date IS DISTINCT FROM OLD.end_date
     OR NEW.days_count IS DISTINCT FROM OLD.days_count
     OR NEW.base_amount_mad IS DISTINCT FROM OLD.base_amount_mad
     OR NEW.discount_mad IS DISTINCT FROM OLD.discount_mad
     OR NEW.delivery_requested IS DISTINCT FROM OLD.delivery_requested
     OR NEW.delivery_fee_mad IS DISTINCT FROM OLD.delivery_fee_mad
     OR NEW.platform_commission_mad IS DISTINCT FROM OLD.platform_commission_mad
     OR NEW.deposit_mad IS DISTINCT FROM OLD.deposit_mad
     OR NEW.total_paid_mad IS DISTINCT FROM OLD.total_paid_mad
     OR NEW.points_earned IS DISTINCT FROM OLD.points_earned
     OR NEW.handover_otp IS DISTINCT FROM OLD.handover_otp
     OR NEW.return_otp IS DISTINCT FROM OLD.return_otp
     OR NEW.proof_receipt IS DISTINCT FROM OLD.proof_receipt THEN
    RAISE EXCEPTION 'Forbidden update to protected booking financial or OTP fields' USING ERRCODE = '42501';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (
      (auth.uid() = OLD.owner_id AND OLD.status = 'pending' AND NEW.status IN ('confirmed', 'approved'))
      OR (OLD.status IN ('pending', 'confirmed', 'approved') AND NEW.status = 'cancelled')
      OR (OLD.status NOT IN ('completed', 'cancelled') AND NEW.status = 'disputed')
    ) THEN
      RAISE EXCEPTION 'Invalid booking status transition; use OTP verification RPCs' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bookings_update_security ON public.bookings;
CREATE TRIGGER trg_bookings_update_security
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_booking_update_security();

CREATE OR REPLACE FUNCTION public.enforce_item_update_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('app.bypass_item_guard', true) = '1'
     OR public.is_admin()
     OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF OLD.status IN ('rejected', 'changes_requested', 'under_review', 'reported', 'pending_review')
     AND NEW.status NOT IN ('pending_review', OLD.status) THEN
    RAISE EXCEPTION 'Moderated listings must be resubmitted for Admin review' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_items_update_security ON public.items;
CREATE TRIGGER trg_items_update_security
  BEFORE UPDATE ON public.items
  FOR EACH ROW EXECUTE FUNCTION public.enforce_item_update_security();

-- Safe stage-gated OTP lookup (owner_id can NEVER read renter's OTPs)
CREATE OR REPLACE FUNCTION public.get_my_booking_otps(p_booking_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking not found');
  END IF;

  IF auth.uid() <> v_booking.renter_id AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only the renter can view booking OTP codes');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'handover_otp', CASE
      WHEN public.is_admin() OR v_booking.status IN ('pending', 'confirmed', 'approved') THEN v_booking.handover_otp
      ELSE NULL
    END,
    'return_otp', CASE
      WHEN public.is_admin() OR v_booking.status IN ('active', 'handover_verified', 'return_verified') THEN v_booking.return_otp
      ELSE NULL
    END
  );
END;
$$;

-- Safe Wallet Top-Up RPC
CREATE OR REPLACE FUNCTION public.top_up_wallet(
  p_amount_mad NUMERIC,
  p_method_label TEXT DEFAULT 'CMI Card'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount NUMERIC(12, 2);
  v_profile public.profiles%ROWTYPE;
  v_new_balance NUMERIC(12, 2);
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Sign in required to recharge wallet.');
  END IF;

  IF NOT public.is_active_account() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Account is suspended');
  END IF;

  v_amount := ROUND(COALESCE(p_amount_mad, 0), 2);
  IF v_amount < 20 OR v_amount > 50000 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Enter an amount between 20 MAD and 50,000 MAD.');
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Profile not found');
  END IF;

  v_new_balance := ROUND(v_profile.wallet_balance_mad + v_amount, 2);

  PERFORM set_config('app.bypass_profile_guard', '1', true);
  UPDATE public.profiles SET wallet_balance_mad = v_new_balance WHERE id = auth.uid();

  INSERT INTO public.transactions (user_id, type, amount_mad, points_delta, description, status)
  VALUES (
    auth.uid(),
    'wallet_topup',
    v_amount,
    0,
    format('Wallet recharge via %s', COALESCE(NULLIF(trim(p_method_label), ''), 'CMI Card')),
    'completed'
  );

  RETURN jsonb_build_object('ok', true, 'new_balance', v_new_balance, 'added', v_amount);
END;
$$;

-- Safe Instant Wallet Payout / Withdrawal RPC
CREATE OR REPLACE FUNCTION public.request_wallet_payout(
  p_amount_mad NUMERIC,
  p_rib_label TEXT DEFAULT 'Moroccan Bank Transfer (RIB)'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount NUMERIC(12, 2);
  v_profile public.profiles%ROWTYPE;
  v_new_balance NUMERIC(12, 2);
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  IF NOT public.is_active_account() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Account is suspended');
  END IF;

  v_amount := ROUND(COALESCE(p_amount_mad, 0), 2);
  IF v_amount < 50 OR v_amount > 50000 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Enter a withdrawal amount between 50 MAD and 50,000 MAD.');
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Profile not found');
  END IF;

  IF v_profile.wallet_balance_mad < v_amount THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Insufficient wallet balance.');
  END IF;

  v_new_balance := ROUND(v_profile.wallet_balance_mad - v_amount, 2);

  PERFORM set_config('app.bypass_profile_guard', '1', true);
  UPDATE public.profiles SET wallet_balance_mad = v_new_balance WHERE id = auth.uid();

  INSERT INTO public.transactions (user_id, type, amount_mad, points_delta, description, status)
  VALUES (
    auth.uid(),
    'payout',
    -v_amount,
    0,
    format('Instant payout to %s', COALESCE(NULLIF(trim(p_rib_label), ''), 'Moroccan Bank Transfer (RIB)')),
    'completed'
  );

  RETURN jsonb_build_object('ok', true, 'new_balance', v_new_balance, 'withdrawn', v_amount);
END;
$$;

-- Verify Handover OTP (Locked & Stage-Validated)
CREATE OR REPLACE FUNCTION public.verify_handover_otp(p_booking_id UUID, p_otp TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking not found');
  END IF;

  IF auth.uid() NOT IN (v_booking.renter_id, v_booking.owner_id) AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Unauthorized');
  END IF;

  IF v_booking.status NOT IN ('pending', 'confirmed', 'approved') THEN
    RETURN jsonb_build_object('ok', false, 'error', format('Handover OTP not valid in status "%s"', v_booking.status));
  END IF;

  IF v_booking.handover_otp <> p_otp THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid 4-digit Handover OTP');
  END IF;

  PERFORM set_config('app.bypass_booking_guard', '1', true);
  PERFORM set_config('app.bypass_item_guard', '1', true);

  UPDATE public.bookings SET status = 'active' WHERE id = p_booking_id;
  UPDATE public.items SET status = 'rented' WHERE id = v_booking.item_id;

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

-- Verify Return OTP (Locked & Stage-Validated)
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
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking not found');
  END IF;

  IF auth.uid() NOT IN (v_booking.renter_id, v_booking.owner_id) AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Unauthorized');
  END IF;

  IF v_booking.status NOT IN ('active', 'handover_verified', 'return_verified') THEN
    RETURN jsonb_build_object('ok', false, 'error', format('Return OTP not valid in status "%s"', v_booking.status));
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

  PERFORM set_config('app.bypass_booking_guard', '1', true);
  PERFORM set_config('app.bypass_profile_guard', '1', true);
  PERFORM set_config('app.bypass_item_guard', '1', true);

  UPDATE public.bookings SET status = 'completed', proof_receipt = v_receipt WHERE id = p_booking_id;
  UPDATE public.items SET status = 'available' WHERE id = v_booking.item_id;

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

-- Atomic Admin Dispute Escrow Settlement
CREATE OR REPLACE FUNCTION public.resolve_dispute_with_escrow(
  p_dispute_id UUID,
  p_resolution TEXT DEFAULT '',
  p_outcome TEXT DEFAULT 'resolved_renter',
  p_renter_refund_mad NUMERIC DEFAULT NULL,
  p_owner_payout_mad NUMERIC DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dispute public.disputes%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
  v_pool NUMERIC(12, 2);
  v_renter_refund NUMERIC(12, 2);
  v_owner_payout NUMERIC(12, 2);
  v_admin_email TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin access required');
  END IF;

  IF p_outcome NOT IN ('resolved_renter', 'resolved_owner', 'split') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid dispute outcome');
  END IF;

  SELECT * INTO v_dispute FROM public.disputes WHERE id = p_dispute_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Dispute not found');
  END IF;

  IF v_dispute.status NOT IN ('open', 'under_review') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Dispute is already resolved');
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = v_dispute.booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Associated booking not found');
  END IF;

  v_pool := GREATEST(0, COALESCE(v_booking.total_paid_mad, 0));

  IF p_outcome = 'resolved_renter' THEN
    v_renter_refund := LEAST(v_pool, GREATEST(0, COALESCE(p_renter_refund_mad, v_pool)));
    v_owner_payout := LEAST(v_pool - v_renter_refund, GREATEST(0, COALESCE(p_owner_payout_mad, 0)));
  ELSIF p_outcome = 'resolved_owner' THEN
    v_owner_payout := LEAST(
      v_pool,
      GREATEST(0, COALESCE(p_owner_payout_mad, GREATEST(0, (v_booking.base_amount_mad - v_booking.discount_mad) - v_booking.platform_commission_mad + v_booking.deposit_mad)))
    );
    v_renter_refund := LEAST(v_pool - v_owner_payout, GREATEST(0, COALESCE(p_renter_refund_mad, 0)));
  ELSE
    v_renter_refund := LEAST(v_pool, GREATEST(0, COALESCE(p_renter_refund_mad, ROUND(v_pool / 2.0, 2))));
    v_owner_payout := LEAST(v_pool - v_renter_refund, GREATEST(0, COALESCE(p_owner_payout_mad, ROUND(v_pool - v_renter_refund, 2))));
  END IF;

  PERFORM set_config('app.bypass_booking_guard', '1', true);
  PERFORM set_config('app.bypass_profile_guard', '1', true);
  PERFORM set_config('app.bypass_item_guard', '1', true);

  UPDATE public.disputes
  SET status = p_outcome,
      resolution_notes = COALESCE(NULLIF(trim(p_resolution), ''), format('Resolved by Admin as %s', p_outcome)),
      resolved_by = auth.uid()
  WHERE id = p_dispute_id;

  UPDATE public.bookings
  SET status = 'completed'
  WHERE id = v_booking.id;

  UPDATE public.items
  SET status = 'available'
  WHERE id = v_booking.item_id AND status = 'rented';

  IF v_renter_refund > 0 THEN
    UPDATE public.profiles
    SET wallet_balance_mad = ROUND(wallet_balance_mad + v_renter_refund, 2)
    WHERE id = v_booking.renter_id;

    INSERT INTO public.transactions (user_id, booking_id, type, amount_mad, points_delta, description, status)
    VALUES (
      v_booking.renter_id,
      v_booking.id,
      'deposit_refund',
      v_renter_refund,
      0,
      format('Dispute escrow refund (%s) for %s', p_outcome, v_booking.booking_code),
      'completed'
    );
  END IF;

  IF v_owner_payout > 0 THEN
    UPDATE public.profiles
    SET wallet_balance_mad = ROUND(wallet_balance_mad + v_owner_payout, 2)
    WHERE id = v_booking.owner_id;

    INSERT INTO public.transactions (user_id, booking_id, type, amount_mad, points_delta, description, status)
    VALUES (
      v_booking.owner_id,
      v_booking.id,
      'payout',
      v_owner_payout,
      0,
      format('Dispute escrow payout (%s) for %s', p_outcome, v_booking.booking_code),
      'completed'
    );
  END IF;

  INSERT INTO public.notifications (user_id, title, body, type, link)
  VALUES
    (
      v_booking.renter_id,
      format('Dispute Resolved (%s)', v_booking.booking_code),
      format('Outcome: %s. %s MAD credited to your wallet.', p_outcome, v_renter_refund),
      'dispute',
      '/dashboard?tab=wallet'
    ),
    (
      v_booking.owner_id,
      format('Dispute Resolved (%s)', v_booking.booking_code),
      format('Outcome: %s. %s MAD credited to your wallet.', p_outcome, v_owner_payout),
      'dispute',
      '/dashboard?tab=wallet'
    );

  SELECT email INTO v_admin_email FROM public.profiles WHERE id = auth.uid();
  INSERT INTO public.admin_audit_logs (admin_id, admin_email, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    COALESCE(v_admin_email, ''),
    'dispute_resolve',
    'dispute',
    p_dispute_id::text,
    jsonb_build_object(
      'booking_id', v_booking.id,
      'outcome', p_outcome,
      'renter_refund_mad', v_renter_refund,
      'owner_payout_mad', v_owner_payout
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'outcome', p_outcome,
    'renter_refund_mad', v_renter_refund,
    'owner_payout_mad', v_owner_payout
  );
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

  PERFORM set_config('app.bypass_profile_guard', '1', true);
  UPDATE public.profiles
  SET loopa_points = loopa_points - p_points,
      wallet_balance_mad = wallet_balance_mad + v_mad
  WHERE id = auth.uid();

  INSERT INTO public.transactions (user_id, type, amount_mad, points_delta, description, status)
  VALUES (auth.uid(), 'points_convert', v_mad, -p_points, format('Converted %s LOOPA Points to %s MAD', p_points, v_mad), 'completed');

  RETURN jsonb_build_object('ok', true, 'mad_added', v_mad);
END;
$$;

-- Admin Delete Account
CREATE OR REPLACE FUNCTION public.admin_delete_account(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_target_email TEXT;
  v_admin_email TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin access required');
  END IF;

  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'User ID is required');
  END IF;

  IF p_user_id = auth.uid() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot delete your own active admin account');
  END IF;

  SELECT email INTO v_target_email FROM public.profiles WHERE id = p_user_id;
  SELECT email INTO v_admin_email FROM public.profiles WHERE id = auth.uid();

  DELETE FROM auth.users WHERE id = p_user_id;

  IF NOT FOUND THEN
    DELETE FROM public.profiles WHERE id = p_user_id;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, admin_email, action, target_type, target_id, details)
  VALUES (auth.uid(), COALESCE(v_admin_email, ''), 'user_delete', 'profile', p_user_id::text, jsonb_build_object('email', COALESCE(v_target_email, '')));

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- Self-Service Account Deletion Eligibility Check
CREATE OR REPLACE FUNCTION public.check_account_deletion_eligibility()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_wallet_balance NUMERIC(12, 2) := 0;
  v_active_bookings INTEGER := 0;
  v_held_escrow_mad NUMERIC(12, 2) := 0;
  v_held_escrow_count INTEGER := 0;
  v_held_tx_count INTEGER := 0;
  v_open_disputes INTEGER := 0;
  v_open_reports INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(wallet_balance_mad, 0)
  INTO v_wallet_balance
  FROM public.profiles
  WHERE id = v_uid;

  SELECT
    COUNT(*),
    COALESCE(SUM(CASE WHEN deposit_mad > 0 THEN deposit_mad ELSE 0 END), 0),
    COUNT(*) FILTER (WHERE deposit_mad > 0)
  INTO v_active_bookings, v_held_escrow_mad, v_held_escrow_count
  FROM public.bookings
  WHERE (renter_id = v_uid OR owner_id = v_uid)
    AND status NOT IN ('completed', 'cancelled');

  SELECT COUNT(*)
  INTO v_held_tx_count
  FROM public.transactions
  WHERE user_id = v_uid AND status = 'held';

  SELECT COUNT(*)
  INTO v_open_disputes
  FROM public.disputes d
  LEFT JOIN public.bookings b ON b.id = d.booking_id
  WHERE d.status IN ('open', 'under_review')
    AND (d.opened_by = v_uid OR b.renter_id = v_uid OR b.owner_id = v_uid);

  SELECT COUNT(*)
  INTO v_open_reports
  FROM public.reports r
  LEFT JOIN public.items i ON i.id = r.target_item_id
  WHERE r.status IN ('open', 'reviewing')
    AND (r.reporter_id = v_uid OR r.target_user_id = v_uid OR i.owner_id = v_uid);

  RETURN jsonb_build_object(
    'ok', true,
    'eligible', (
      v_active_bookings = 0
      AND v_held_escrow_mad <= 0
      AND v_held_escrow_count = 0
      AND v_held_tx_count = 0
      AND v_open_disputes = 0
      AND v_open_reports = 0
      AND v_wallet_balance <= 0
    ),
    'active_bookings', v_active_bookings,
    'held_escrow_mad', v_held_escrow_mad,
    'held_escrow_count', GREATEST(v_held_escrow_count, v_held_tx_count),
    'open_disputes', v_open_disputes,
    'open_reports', v_open_reports,
    'wallet_balance_mad', v_wallet_balance
  );
END;
$$;

-- Self-Service Permanent Account Deletion (with Escrow, Bookings, Disputes & Balance Safeguards)
CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_wallet_balance NUMERIC(12, 2) := 0;
  v_active_bookings INTEGER := 0;
  v_held_escrow_mad NUMERIC(12, 2) := 0;
  v_held_escrow_count INTEGER := 0;
  v_held_tx_count INTEGER := 0;
  v_open_disputes INTEGER := 0;
  v_open_reports INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_profile.role = 'admin' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Administrator accounts cannot be self-deleted from profile settings.'
    );
  END IF;

  v_wallet_balance := COALESCE(v_profile.wallet_balance_mad, 0);

  SELECT
    COUNT(*),
    COALESCE(SUM(CASE WHEN deposit_mad > 0 THEN deposit_mad ELSE 0 END), 0),
    COUNT(*) FILTER (WHERE deposit_mad > 0)
  INTO v_active_bookings, v_held_escrow_mad, v_held_escrow_count
  FROM public.bookings
  WHERE (renter_id = v_uid OR owner_id = v_uid)
    AND status NOT IN ('completed', 'cancelled');

  SELECT COUNT(*)
  INTO v_held_tx_count
  FROM public.transactions
  WHERE user_id = v_uid AND status = 'held';

  SELECT COUNT(*)
  INTO v_open_disputes
  FROM public.disputes d
  LEFT JOIN public.bookings b ON b.id = d.booking_id
  WHERE d.status IN ('open', 'under_review')
    AND (d.opened_by = v_uid OR b.renter_id = v_uid OR b.owner_id = v_uid);

  SELECT COUNT(*)
  INTO v_open_reports
  FROM public.reports r
  LEFT JOIN public.items i ON i.id = r.target_item_id
  WHERE r.status IN ('open', 'reviewing')
    AND (r.reporter_id = v_uid OR r.target_user_id = v_uid OR i.owner_id = v_uid);

  IF v_active_bookings > 0
     OR v_held_escrow_mad > 0
     OR v_held_escrow_count > 0
     OR v_held_tx_count > 0
     OR v_open_disputes > 0
     OR v_open_reports > 0
     OR v_wallet_balance > 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Please settle active bookings, held escrow deposits, open disputes/reports, and withdraw any remaining wallet balance before deleting your account.',
      'active_bookings', v_active_bookings,
      'held_escrow_mad', v_held_escrow_mad,
      'held_escrow_count', GREATEST(v_held_escrow_count, v_held_tx_count),
      'open_disputes', v_open_disputes,
      'open_reports', v_open_reports,
      'wallet_balance_mad', v_wallet_balance
    );
  END IF;

  -- Clean up & anonymize dependent rows in dependency order to satisfy all foreign key constraints
  DELETE FROM public.favorites
  WHERE user_id = v_uid
     OR item_id IN (SELECT id FROM public.items WHERE owner_id = v_uid);

  DELETE FROM public.notifications WHERE user_id = v_uid;
  DELETE FROM public.subscriptions WHERE user_id = v_uid;

  DELETE FROM public.condition_logs
  WHERE uploaded_by = v_uid
     OR booking_id IN (SELECT id FROM public.bookings WHERE renter_id = v_uid OR owner_id = v_uid);

  DELETE FROM public.messages WHERE sender_id = v_uid OR receiver_id = v_uid;
  DELETE FROM public.conversations WHERE participant_a = v_uid OR participant_b = v_uid;

  DELETE FROM public.reviews
  WHERE reviewer_id = v_uid
     OR reviewee_id = v_uid
     OR item_id IN (SELECT id FROM public.items WHERE owner_id = v_uid);

  UPDATE public.reports SET resolved_by = NULL WHERE resolved_by = v_uid;
  DELETE FROM public.reports
  WHERE reporter_id = v_uid
     OR target_user_id = v_uid
     OR target_item_id IN (SELECT id FROM public.items WHERE owner_id = v_uid);

  UPDATE public.disputes SET resolved_by = NULL WHERE resolved_by = v_uid;
  DELETE FROM public.disputes
  WHERE opened_by = v_uid
     OR booking_id IN (SELECT id FROM public.bookings WHERE renter_id = v_uid OR owner_id = v_uid);

  DELETE FROM public.transactions WHERE user_id = v_uid;
  UPDATE public.transactions
  SET booking_id = NULL
  WHERE booking_id IN (SELECT id FROM public.bookings WHERE renter_id = v_uid OR owner_id = v_uid);

  DELETE FROM public.bookings WHERE renter_id = v_uid OR owner_id = v_uid;
  DELETE FROM public.items WHERE owner_id = v_uid;

  UPDATE public.support_tickets
  SET user_id = NULL, email = 'deleted@loopa.local'
  WHERE user_id = v_uid;

  UPDATE public.admin_audit_logs SET admin_id = NULL WHERE admin_id = v_uid;
  UPDATE public.site_settings SET updated_by = NULL WHERE updated_by = v_uid;

  DELETE FROM public.profiles WHERE id = v_uid;
  DELETE FROM auth.users WHERE id = v_uid;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- Atomic Resell Purchase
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

  IF NOT public.is_active_account() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Account is suspended');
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

  PERFORM set_config('app.bypass_profile_guard', '1', true);
  PERFORM set_config('app.bypass_item_guard', '1', true);
  UPDATE public.items SET status = 'sold' WHERE id = p_item_id;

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

-- Atomic Pack / Membership Plus Wallet Checkout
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

  PERFORM set_config('app.bypass_profile_guard', '1', true);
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

-- Atomic Booking & Escrow Hold Checkout (100% Server-Side Price & Deposit Calculation)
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
  v_days INTEGER;
  v_base_amount NUMERIC(10, 2);
  v_discount NUMERIC(10, 2);
  v_after_discount NUMERIC(10, 2);
  v_commission NUMERIC(10, 2);
  v_delivery_fee NUMERIC(10, 2);
  v_deposit NUMERIC(10, 2);
  v_total_paid NUMERIC(10, 2);
  v_multiplier INTEGER;
  v_points_earned INTEGER;
  v_handover_otp TEXT;
  v_return_otp TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  IF NOT public.is_active_account() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Account is suspended');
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

  v_days := (p_end_date - p_start_date) + 1;
  IF v_days < 1 OR v_days > 90 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking duration must be between 1 and 90 days');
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
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Renter profile not found');
  END IF;

  -- Recompute all financial amounts strictly from database records (never trust client MAD values)
  v_base_amount := ROUND(GREATEST(0, COALESCE(v_item.daily_price_mad, 0)) * v_days, 2);
  v_discount := ROUND(v_base_amount * (GREATEST(0, LEAST(60, COALESCE(v_item.last_minute_discount_pct, 0))) / 100.0), 0);
  v_after_discount := GREATEST(0, v_base_amount - v_discount);
  v_commission := ROUND(v_after_discount * 0.15, 2);
  v_delivery_fee := CASE
    WHEN COALESCE(p_delivery_requested, FALSE) AND COALESCE(v_item.delivery_available, FALSE) THEN
      CASE WHEN COALESCE(v_renter.membership_tier, 'none') <> 'none' THEN 0 ELSE GREATEST(0, COALESCE(v_item.delivery_fee_mad, 15)) END
    ELSE 0
  END;
  v_deposit := GREATEST(0, COALESCE(v_item.deposit_mad, 0));
  v_total_paid := ROUND(v_after_discount + v_delivery_fee + v_deposit, 2);

  IF v_total_paid <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid booking total');
  END IF;

  IF v_renter.wallet_balance_mad < v_total_paid THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Insufficient wallet Solde');
  END IF;

  v_multiplier := CASE WHEN COALESCE(v_renter.membership_tier, 'none') <> 'none' THEN 2 ELSE 1 END;
  v_points_earned := GREATEST(20, ROUND((v_after_discount / 5.0) * v_multiplier)::INTEGER * 4);
  v_handover_otp := lpad((floor(random() * 9000 + 1000))::int::text, 4, '0');
  v_return_otp := lpad((floor(random() * 9000 + 1000))::int::text, 4, '0');

  PERFORM set_config('app.bypass_profile_guard', '1', true);
  UPDATE public.profiles
  SET wallet_balance_mad = ROUND(wallet_balance_mad - v_total_paid, 2)
  WHERE id = auth.uid();

  v_status := CASE WHEN v_item.instant_booking THEN 'confirmed' ELSE 'pending' END;

  INSERT INTO public.bookings (
    booking_code, item_id, renter_id, owner_id, start_date, end_date, days_count,
    base_amount_mad, discount_mad, delivery_requested, delivery_fee_mad,
    platform_commission_mad, deposit_mad, total_paid_mad, points_earned, status,
    handover_otp, return_otp, is_group_rental, group_members
  )
  VALUES (
    p_booking_code, p_item_id, auth.uid(), v_item.owner_id, p_start_date, p_end_date, v_days,
    v_base_amount, v_discount, COALESCE(p_delivery_requested, FALSE) AND COALESCE(v_item.delivery_available, FALSE), v_delivery_fee,
    v_commission, v_deposit, v_total_paid, v_points_earned, v_status,
    v_handover_otp, v_return_otp, COALESCE(p_is_group_rental, FALSE), COALESCE(p_group_members, '[]'::jsonb)
  )
  RETURNING id INTO v_booking_id;

  -- Provision booking conversation thread automatically
  INSERT INTO public.conversations (kind, booking_id, participant_a, participant_b, is_admin_thread)
  VALUES ('booking', v_booking_id, auth.uid(), v_item.owner_id, FALSE)
  ON CONFLICT (booking_id) DO NOTHING;

  INSERT INTO public.transactions (user_id, booking_id, type, amount_mad, points_delta, description, status)
  VALUES (
    auth.uid(),
    v_booking_id,
    'deposit_hold',
    -v_total_paid,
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

  RETURN jsonb_build_object(
    'ok', true,
    'booking_id', v_booking_id,
    'total_paid_mad', v_total_paid,
    'handover_otp', v_handover_otp
  );
END;
$$;

-- ============================================================================
-- 5. HARDENED PRODUCTION ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.condition_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

-- Profiles: Strictly private to owner or admin (public fields exposed via public_profiles view)
DROP POLICY IF EXISTS "Profiles are readable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users read own profile or admin" ON public.profiles;
CREATE POLICY "Users read own profile or admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (public.is_admin() OR auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND role = 'user'
    AND account_status = 'active'
    AND wallet_balance_mad = 0
    AND loopa_points = 0
    AND kyc_status IN ('none', 'unverified')
    AND verified_owner = FALSE
  );

DROP POLICY IF EXISTS "Admins can delete profiles" ON public.profiles;
CREATE POLICY "Admins can delete profiles" ON public.profiles
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- Items
DROP POLICY IF EXISTS "Items are publicly viewable" ON public.items;
CREATE POLICY "Items are publicly viewable" ON public.items
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can list items" ON public.items;
CREATE POLICY "Authenticated users can list items" ON public.items
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = owner_id AND public.is_active_account());

DROP POLICY IF EXISTS "Owners or admins can update items" ON public.items;
CREATE POLICY "Owners or admins can update items" ON public.items
  FOR UPDATE TO authenticated
  USING (auth.uid() = owner_id OR public.is_admin())
  WITH CHECK (auth.uid() = owner_id OR public.is_admin());

DROP POLICY IF EXISTS "Owners or admins can delete items" ON public.items;
CREATE POLICY "Owners or admins can delete items" ON public.items
  FOR DELETE TO authenticated
  USING (auth.uid() = owner_id OR public.is_admin());

-- Bookings: Strictly private to renter, owner, or admin (NO public/anon read!)
DROP POLICY IF EXISTS "Bookings visible to participants or public dates" ON public.bookings;
DROP POLICY IF EXISTS "Bookings visible to participants or admin" ON public.bookings;
CREATE POLICY "Bookings visible to participants or admin" ON public.bookings
  FOR SELECT TO authenticated
  USING (auth.uid() IN (renter_id, owner_id) OR public.is_admin());

DROP POLICY IF EXISTS "Authenticated users can create bookings" ON public.bookings;
CREATE POLICY "Authenticated users can create bookings" ON public.bookings
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = renter_id AND public.is_active_account());

DROP POLICY IF EXISTS "Participants or admins can update bookings" ON public.bookings;
CREATE POLICY "Participants or admins can update bookings" ON public.bookings
  FOR UPDATE TO authenticated
  USING (auth.uid() IN (renter_id, owner_id) OR public.is_admin())
  WITH CHECK (auth.uid() IN (renter_id, owner_id) OR public.is_admin());

-- Condition Logs
DROP POLICY IF EXISTS "Condition logs visible to booking participants or admin" ON public.condition_logs;
CREATE POLICY "Condition logs visible to booking participants or admin" ON public.condition_logs
  FOR SELECT TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND auth.uid() IN (b.renter_id, b.owner_id)
    )
  );

DROP POLICY IF EXISTS "Participants can insert condition logs" ON public.condition_logs;
CREATE POLICY "Participants can insert condition logs" ON public.condition_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = uploaded_by AND EXISTS (
      SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND auth.uid() IN (b.renter_id, b.owner_id)
    )
  );

-- Subscriptions
DROP POLICY IF EXISTS "Users manage own subscriptions" ON public.subscriptions;
CREATE POLICY "Users manage own subscriptions" ON public.subscriptions
  FOR ALL TO authenticated
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id);

-- Conversations
DROP POLICY IF EXISTS "Conversations visible to participants or admin" ON public.conversations;
CREATE POLICY "Conversations visible to participants or admin" ON public.conversations
  FOR SELECT TO authenticated
  USING (auth.uid() IN (participant_a, participant_b) OR public.is_admin());

DROP POLICY IF EXISTS "Users or admin can create conversations" ON public.conversations;
CREATE POLICY "Users or admin can create conversations" ON public.conversations
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IN (participant_a, participant_b) OR public.is_admin());

DROP POLICY IF EXISTS "Participants or admin can update conversations" ON public.conversations;
CREATE POLICY "Participants or admin can update conversations" ON public.conversations
  FOR UPDATE TO authenticated
  USING (auth.uid() IN (participant_a, participant_b) OR public.is_admin());

-- Messages (strict read-receipt privacy for admin threads)
DROP POLICY IF EXISTS "Messages visible to sender, receiver, or admin" ON public.messages;
CREATE POLICY "Messages visible to sender, receiver, or admin" ON public.messages
  FOR SELECT TO authenticated
  USING (auth.uid() IN (sender_id, receiver_id) OR public.is_admin());

DROP POLICY IF EXISTS "Users can send messages" ON public.messages;
CREATE POLICY "Users can send messages" ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = sender_id AND public.is_active_account());

DROP POLICY IF EXISTS "Receivers can mark regular user messages read" ON public.messages;
CREATE POLICY "Receivers can mark regular user messages read" ON public.messages
  FOR UPDATE TO authenticated
  USING (auth.uid() = receiver_id AND NOT public.is_admin() AND is_admin_message = FALSE)
  WITH CHECK (auth.uid() = receiver_id AND NOT public.is_admin() AND is_admin_message = FALSE);

-- Transactions
DROP POLICY IF EXISTS "Users see own transactions or admin" ON public.transactions;
CREATE POLICY "Users see own transactions or admin" ON public.transactions
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users insert own transactions" ON public.transactions;
CREATE POLICY "Users insert own transactions" ON public.transactions
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

-- Disputes
DROP POLICY IF EXISTS "Disputes visible to participants or admin" ON public.disputes;
CREATE POLICY "Disputes visible to participants or admin" ON public.disputes
  FOR SELECT TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND auth.uid() IN (b.renter_id, b.owner_id)
    )
  );

DROP POLICY IF EXISTS "Participants can open disputes" ON public.disputes;
CREATE POLICY "Participants can open disputes" ON public.disputes
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = opened_by
    AND public.is_active_account()
    AND EXISTS (
      SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND auth.uid() IN (b.renter_id, b.owner_id)
    )
  );

DROP POLICY IF EXISTS "Admins can resolve disputes" ON public.disputes;
CREATE POLICY "Admins can resolve disputes" ON public.disputes
  FOR UPDATE TO authenticated
  USING (public.is_admin());

-- Reviews
DROP POLICY IF EXISTS "Reviews are public" ON public.reviews;
CREATE POLICY "Reviews are public" ON public.reviews
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can write reviews" ON public.reviews;
CREATE POLICY "Authenticated users can write reviews" ON public.reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = reviewer_id
    AND reviewer_id <> reviewee_id
    AND public.is_active_account()
  );

DROP POLICY IF EXISTS "Authors or admins can delete reviews" ON public.reviews;
CREATE POLICY "Authors or admins can delete reviews" ON public.reviews
  FOR DELETE TO authenticated
  USING (auth.uid() = reviewer_id OR public.is_admin());

-- Reports (Users submit & view own; Admins moderate all)
DROP POLICY IF EXISTS "Users view own reports or admin" ON public.reports;
CREATE POLICY "Users view own reports or admin" ON public.reports
  FOR SELECT TO authenticated
  USING (auth.uid() = reporter_id OR public.is_admin());

DROP POLICY IF EXISTS "Authenticated users submit reports" ON public.reports;
CREATE POLICY "Authenticated users submit reports" ON public.reports
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = reporter_id AND public.is_active_account());

DROP POLICY IF EXISTS "Admins manage reports" ON public.reports;
CREATE POLICY "Admins manage reports" ON public.reports
  FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Favorites
DROP POLICY IF EXISTS "Users manage own favorites" ON public.favorites;
CREATE POLICY "Users manage own favorites" ON public.favorites
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Notifications
DROP POLICY IF EXISTS "Users read/update own notifications" ON public.notifications;
CREATE POLICY "Users read/update own notifications" ON public.notifications
  FOR ALL TO authenticated
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

-- Support Tickets
DROP POLICY IF EXISTS "Anyone can submit support ticket" ON public.support_tickets;
CREATE POLICY "Anyone can submit support ticket" ON public.support_tickets
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Users read own tickets or admin" ON public.support_tickets;
CREATE POLICY "Users read own tickets or admin" ON public.support_tickets
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Admins can update support tickets" ON public.support_tickets;
CREATE POLICY "Admins can update support tickets" ON public.support_tickets
  FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Admin Audit Logs (Strict Admin-Only!)
DROP POLICY IF EXISTS "Admins read audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins read audit logs" ON public.admin_audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins insert audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins insert audit logs" ON public.admin_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

-- Site Settings (Anyone anon & authenticated can SELECT; ONLY admins can UPDATE/INSERT)
DROP POLICY IF EXISTS "Anyone can read site settings" ON public.site_settings;
CREATE POLICY "Anyone can read site settings" ON public.site_settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can update site settings" ON public.site_settings;
CREATE POLICY "Admins can update site settings" ON public.site_settings
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can insert site settings" ON public.site_settings;
CREATE POLICY "Admins can insert site settings" ON public.site_settings
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 6. LEAST-PRIVILEGE ROLE GRANTS
-- ============================================================================

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Service role keeps full backend/Edge Function access across public schema
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Anonymous visitors can ONLY read public items, reviews, public_profiles view, site_settings, and submit support tickets
GRANT SELECT ON public.items, public.reviews, public.public_profiles, public.site_settings TO anon;
GRANT INSERT ON public.support_tickets TO anon;

-- Authenticated users get table grants enforced by strict RLS policies & column-level OTP protection
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
REVOKE SELECT ON public.bookings FROM authenticated;
GRANT SELECT (
  id, booking_code, item_id, renter_id, owner_id, start_date, end_date, days_count,
  base_amount_mad, discount_mad, delivery_requested, delivery_fee_mad,
  platform_commission_mad, deposit_mad, total_paid_mad, points_earned,
  status, is_group_rental, group_members, proof_receipt, created_at, updated_at
) ON public.bookings TO authenticated;
GRANT SELECT ON public.public_profiles TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_account() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_item_booked_dates(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_or_create_conversation(UUID, UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_messages_read(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_report(TEXT, UUID, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_item_to_admin(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_item_has_open_report(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_booking_otps(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.top_up_wallet(NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_wallet_payout(NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_handover_otp(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_return_otp(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_dispute_with_escrow(UUID, TEXT, TEXT, NUMERIC, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.convert_loopa_points(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_account(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.check_account_deletion_eligibility() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_account_deletion_eligibility() TO authenticated;
REVOKE ALL ON FUNCTION public.delete_own_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_own_account() TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_resell_purchase(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.activate_pack_with_wallet(TEXT, TEXT, NUMERIC, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_booking_with_wallet(UUID, DATE, DATE, INTEGER, NUMERIC, NUMERIC, BOOLEAN, NUMERIC, NUMERIC, NUMERIC, NUMERIC, INTEGER, TEXT, TEXT, TEXT, BOOLEAN, JSONB) TO authenticated;

-- ============================================================================
-- 7. STORAGE BUCKETS (Public Media + Private KYC) & REALTIME PUBLICATION
-- ============================================================================

ALTER TABLE public.profiles REPLICA IDENTITY FULL;
ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER TABLE public.site_settings REPLICA IDENTITY FULL;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'items', 'bookings', 'conversations', 'messages', 'notifications',
    'disputes', 'condition_logs', 'profiles', 'support_tickets',
    'reviews', 'reports', 'favorites', 'admin_audit_logs', 'site_settings'
  ]
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END LOOP;
END;
$$;

-- kyc-docs is strictly PRIVATE (public = false); access via signed URLs only
-- Enforce 5 MB max file size and image MIME allowlist at the Storage bucket level too
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('item-photos', 'item-photos', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']),
  ('item-images', 'item-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']),
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']),
  ('condition-logs', 'condition-logs', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']),
  ('chat-attachments', 'chat-attachments', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']),
  ('kyc-docs', 'kyc-docs', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public read item photos" ON storage.objects;
CREATE POLICY "Public read item photos" ON storage.objects
  FOR SELECT USING (
    bucket_id IN ('item-photos', 'item-images', 'avatars', 'condition-logs', 'chat-attachments')
    OR (bucket_id = 'kyc-docs' AND (auth.uid() = owner OR public.is_admin()))
  );

DROP POLICY IF EXISTS "Authenticated upload to LOOPA buckets" ON storage.objects;
CREATE POLICY "Authenticated upload to LOOPA buckets" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('item-photos', 'item-images', 'avatars', 'condition-logs', 'chat-attachments', 'kyc-docs')
  );

DROP POLICY IF EXISTS "Users can update own objects" ON storage.objects;
CREATE POLICY "Users can update own objects" ON storage.objects
  FOR UPDATE TO authenticated
  USING (auth.uid() = owner);

DROP POLICY IF EXISTS "Users can delete own objects" ON storage.objects;
CREATE POLICY "Users can delete own objects" ON storage.objects
  FOR DELETE TO authenticated
  USING (auth.uid() = owner);

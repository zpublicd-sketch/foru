-- ============================================================================
-- Migration 022: Email Confirmation Gate for Google OAuth & Signup
-- 1. Adds `email_verified` (default TRUE so existing users are never locked out)
--    and `email_verified_at` to `public.profiles`.
-- 2. Locks both columns in `public.enforce_profile_update_security()` against
--    direct PostgREST tampering.
-- 3. Updates `public.handle_new_user()` so:
--    - `loopaadmin@gmail.com` is auto-verified.
--    - New Google OAuth accounts start with `email_verified = FALSE` so they
--      must click the confirmation button (or enter the 6-digit code) sent to
--      their Gmail inbox before accessing protected account pages.
--    - Email/password accounts mirror `auth.users.email_confirmed_at`.
-- 4. Syncs `auth.users.email_confirmed_at` updates automatically.
-- 5. Provides `public.mark_email_verified()` RPC that verifies the user's JWT
--    `amr` claim (must include 'otp' / 'magiclink') or confirmed email provider
--    before setting `email_verified = TRUE`.
-- ============================================================================

-- 1. Extend public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;

UPDATE public.profiles
SET email_verified_at = COALESCE(email_verified_at, created_at)
WHERE email_verified = TRUE
  AND email_verified_at IS NULL;

-- 2. Lock email_verified & email_verified_at alongside all existing protected columns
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
     OR NEW.co2_saved_kg IS DISTINCT FROM OLD.co2_saved_kg
     OR NEW.email_verified IS DISTINCT FROM OLD.email_verified
     OR NEW.email_verified_at IS DISTINCT FROM OLD.email_verified_at THEN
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

-- 3. Update handle_new_user() to require inbox confirmation for new Google OAuth signups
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
  v_is_admin BOOLEAN;
  v_provider TEXT;
  v_email_verified BOOLEAN;
  v_email_verified_at TIMESTAMPTZ;
BEGIN
  v_is_admin := lower(NEW.email) = 'loopaadmin@gmail.com';
  v_provider := lower(COALESCE(NEW.raw_app_meta_data->>'provider', 'email'));

  v_role := COALESCE(NEW.raw_user_meta_data->>'role', 'user');
  IF v_is_admin THEN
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

  IF v_is_admin THEN
    v_email_verified := TRUE;
    v_email_verified_at := NOW();
  ELSIF v_provider = 'google' THEN
    v_email_verified := FALSE;
    v_email_verified_at := NULL;
  ELSE
    v_email_verified := (NEW.email_confirmed_at IS NOT NULL);
    v_email_verified_at := NEW.email_confirmed_at;
  END IF;

  INSERT INTO public.profiles (
    id, email, full_name, avatar_url, phone, city, role, account_mode,
    business_name, verified_owner, kyc_status, email_verified, email_verified_at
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
    v_is_admin,
    CASE WHEN v_is_admin THEN 'approved' ELSE 'unverified' END,
    v_email_verified,
    v_email_verified_at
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

-- 4. Auto-sync email_confirmed_at when email/password user clicks confirmation link
CREATE OR REPLACE FUNCTION public.sync_auth_email_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL
     AND OLD.email_confirmed_at IS NULL
     AND lower(COALESCE(NEW.raw_app_meta_data->>'provider', 'email')) = 'email' THEN
    PERFORM set_config('app.bypass_profile_guard', '1', true);
    UPDATE public.profiles
    SET email_verified = TRUE,
        email_verified_at = COALESCE(email_verified_at, NEW.email_confirmed_at)
    WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_email_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_email_confirmed
  AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.sync_auth_email_confirmed();

-- 5. RPC: Mark current user's email verified after completing OTP / Magic Link confirmation
CREATE OR REPLACE FUNCTION public.mark_email_verified()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_amr JSONB;
  v_has_otp_proof BOOLEAN := FALSE;
  v_provider TEXT := '';
  v_confirmed_at TIMESTAMPTZ;
BEGIN
  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  v_amr := COALESCE(auth.jwt() -> 'amr', '[]'::jsonb);

  SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(v_amr) AS elem
    WHERE elem->>'method' IN ('otp', 'magiclink')
  )
  INTO v_has_otp_proof;

  SELECT
    lower(COALESCE(u.raw_app_meta_data->>'provider', 'email')),
    u.email_confirmed_at
  INTO v_provider, v_confirmed_at
  FROM auth.users u
  WHERE u.id = v_uid;

  IF NOT (
    v_has_otp_proof
    OR (v_provider = 'email' AND v_confirmed_at IS NOT NULL)
  ) THEN
    RETURN FALSE;
  END IF;

  PERFORM set_config('app.bypass_profile_guard', '1', true);

  UPDATE public.profiles
  SET email_verified = TRUE,
      email_verified_at = COALESCE(email_verified_at, NOW())
  WHERE id = v_uid;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_email_verified() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_email_verified() TO authenticated;

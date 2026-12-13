-- ============================================================================
-- LOOPA — Designate loopaAdmin@gmail.com as Platform Admin
-- Run this in Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Backfill any existing auth.users missing from public.profiles (e.g. after table reset)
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
  CASE WHEN lower(u.email) = 'loopaadmin@gmail.com' THEN 'verified' ELSE 'unverified' END
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- 2. Promote existing profile if already signed up
UPDATE public.profiles
SET role = 'admin', verified_owner = TRUE
WHERE lower(email) = 'loopaadmin@gmail.com';

-- 2. Also ensure future signup with loopaAdmin@gmail.com automatically gets admin role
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
  ON CONFLICT (id) DO UPDATE
  SET role = CASE WHEN lower(EXCLUDED.email) = 'loopaadmin@gmail.com' THEN 'admin' ELSE public.profiles.role END;

  BEGIN
    INSERT INTO public.notifications (user_id, title, body, type, link)
    VALUES (
      NEW.id,
      'Welcome to LOOPA Morocco',
      'Your account is ready. Complete CIN verification to unlock Verified Owner status and instant payouts.',
      'info',
      '/profile'
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN NEW;
END;
$$;

-- 3. Re-attach trigger on auth.users so every newly created account always appears in public.profiles
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

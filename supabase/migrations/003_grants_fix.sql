-- ============================================================================
-- LOOPA — Role Privileges (GRANTs) for anon & authenticated Supabase roles
-- Run this in Supabase SQL Editor to resolve 401 / 42501 permission denied errors
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Public read tables (RLS policies still enforce row-level security)
GRANT SELECT ON public.profiles, public.items, public.bookings, public.reviews TO anon;

-- Authenticated full access (guarded by RLS policies)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT INSERT ON public.support_tickets TO anon;

-- Sequences & RPC Functions
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_handover_otp(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_return_otp(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.convert_loopa_points(INTEGER) TO authenticated;

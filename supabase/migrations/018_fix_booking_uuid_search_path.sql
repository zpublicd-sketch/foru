-- ============================================================================
-- LOOPA — Fix create_booking_with_wallet search_path so uuid_generate_v4()
-- resolves cleanly from the extensions schema on Supabase.
-- ============================================================================

ALTER FUNCTION public.create_booking_with_wallet(
  UUID, DATE, DATE, INTEGER, NUMERIC, NUMERIC, BOOLEAN, NUMERIC,
  NUMERIC, NUMERIC, NUMERIC, INTEGER, TEXT, TEXT, TEXT, BOOLEAN,
  JSONB, DOUBLE PRECISION, DOUBLE PRECISION, INTEGER
) SET search_path = public, extensions;

NOTIFY pgrst, 'reload schema';

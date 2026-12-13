-- ============================================================================
-- LOOPA — Storage Buckets & Supabase Realtime Publication (Idempotent)
-- ============================================================================

-- 1. Enable Realtime on all live tables (safe if already added)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['items', 'bookings', 'messages', 'notifications', 'disputes', 'condition_logs', 'profiles', 'support_tickets']
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END LOOP;
END;
$$;

-- 2. Create Storage Buckets
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('item-photos', 'item-photos', true),
  ('avatars', 'avatars', true),
  ('kyc-docs', 'kyc-docs', true),
  ('condition-logs', 'condition-logs', true)
ON CONFLICT (id) DO NOTHING;

-- 3. Storage RLS Policies (Idempotent)
DROP POLICY IF EXISTS "Public read item photos" ON storage.objects;
CREATE POLICY "Public read item photos" ON storage.objects FOR SELECT USING (
  bucket_id IN ('item-photos', 'avatars', 'condition-logs')
  OR (bucket_id = 'kyc-docs' AND (auth.uid() = owner OR public.is_admin()))
);

DROP POLICY IF EXISTS "Authenticated upload to LOOPA buckets" ON storage.objects;
CREATE POLICY "Authenticated upload to LOOPA buckets" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('item-photos', 'avatars', 'condition-logs', 'kyc-docs'));

DROP POLICY IF EXISTS "Users can update own objects" ON storage.objects;
CREATE POLICY "Users can update own objects" ON storage.objects
  FOR UPDATE TO authenticated
  USING (auth.uid() = owner);

DROP POLICY IF EXISTS "Users can delete own objects" ON storage.objects;
CREATE POLICY "Users can delete own objects" ON storage.objects
  FOR DELETE TO authenticated
  USING (auth.uid() = owner);

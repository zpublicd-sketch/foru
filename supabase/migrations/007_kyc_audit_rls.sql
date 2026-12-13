-- ============================================================================
-- LOOPA — Restrict KYC Documents Storage Read Access to Owner & Admins
-- ============================================================================

DROP POLICY IF EXISTS "Public read item photos" ON storage.objects;
CREATE POLICY "Public read item photos" ON storage.objects
  FOR SELECT USING (
    bucket_id IN ('item-photos', 'avatars', 'condition-logs')
    OR (bucket_id = 'kyc-docs' AND (auth.uid() = owner OR public.is_admin()))
  );

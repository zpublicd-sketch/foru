-- ============================================================================
-- Migration 021: Fix Group Rentals RLS Infinite Recursion & Duplicate Reviews
-- 1. Breaks the mutual SELECT RLS recursion between `group_rentals` and
--    `group_rental_participants` (error 42P17) that also broke reads/writes on
--    `item_pickup_instructions`. Uses SECURITY DEFINER helper functions with
--    identical ownership/participant authorization checks.
-- 2. Removes duplicate booking reviews and adds a unique partial index on
--    `public.reviews (booking_id, reviewer_id) WHERE booking_id IS NOT NULL`.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_group_rental_organizer(p_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.group_rentals g
    WHERE g.id = p_group_id
      AND g.organizer_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_group_rental_participant(p_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.group_rental_participants p
    WHERE p.group_rental_id = p_group_id
      AND (
        p.user_id = auth.uid()
        OR lower(p.invited_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
      )
  );
$$;

REVOKE ALL ON FUNCTION public.is_group_rental_organizer(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_group_rental_participant(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_group_rental_organizer(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_group_rental_participant(UUID) TO authenticated;

DROP POLICY IF EXISTS "Group rentals readable by organizer, participant, or admin" ON public.group_rentals;
CREATE POLICY "Group rentals readable by organizer, participant, or admin"
  ON public.group_rentals
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR organizer_id = auth.uid()
    OR public.is_group_rental_participant(id)
  );

DROP POLICY IF EXISTS "Participants readable by organizer, self, or admin" ON public.group_rental_participants;
CREATE POLICY "Participants readable by organizer, self, or admin"
  ON public.group_rental_participants
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR user_id = auth.uid()
    OR lower(invited_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_group_rental_organizer(group_rental_id)
  );

-- Deduplicate any existing duplicate booking reviews (keep earliest) before enforcing unique index
DELETE FROM public.reviews r
USING (
  SELECT id,
         row_number() OVER (PARTITION BY booking_id, reviewer_id ORDER BY created_at ASC, id ASC) AS rn
  FROM public.reviews
  WHERE booking_id IS NOT NULL
) dup
WHERE r.id = dup.id
  AND dup.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_unique_booking_reviewer
  ON public.reviews (booking_id, reviewer_id)
  WHERE booking_id IS NOT NULL;

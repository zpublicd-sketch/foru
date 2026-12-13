-- ============================================================================
-- LOOPA — Item Moderation Workflow (Report Item -> Ask for Edit -> Approve)
-- ============================================================================

ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS admin_review_note TEXT DEFAULT '';

ALTER TABLE public.items ALTER COLUMN status SET DEFAULT 'available';

ALTER TABLE public.items DROP CONSTRAINT IF EXISTS items_status_check;
ALTER TABLE public.items
  ADD CONSTRAINT items_status_check CHECK (
    status IN ('available', 'rented', 'maintenance', 'sold', 'pending_review', 'changes_requested')
  );

-- Ensure all users (logged-in and visitors) can view items and receive realtime inserts
DROP POLICY IF EXISTS "Items are publicly viewable" ON public.items;
CREATE POLICY "Items are publicly viewable" ON public.items FOR SELECT USING (true);
GRANT SELECT ON public.items TO anon, authenticated;

DO $$
BEGIN
  EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.items';
EXCEPTION WHEN duplicate_object THEN
  NULL;
END;
$$;

-- Allow any signed-in user to report an item to Admin
CREATE OR REPLACE FUNCTION public.report_item_to_admin(p_item_id UUID, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item public.items%ROWTYPE;
  v_reporter_email TEXT;
  v_admin RECORD;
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

  FOR v_admin IN SELECT id FROM public.profiles WHERE role = 'admin'
  LOOP
    INSERT INTO public.notifications (user_id, title, body, type, link)
    VALUES (
      v_admin.id,
      format('Item Reported: "%s"', v_item.title),
      format('Reason: %s — Review in Admin Moderation.', p_reason),
      'dispute',
      '/admin'
    );
  END LOOP;

  RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.report_item_to_admin(UUID, TEXT) TO authenticated;

-- Allow admins to close / resolve user item reports in support_tickets
DROP POLICY IF EXISTS "Admins can update support tickets" ON public.support_tickets;
CREATE POLICY "Admins can update support tickets" ON public.support_tickets
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

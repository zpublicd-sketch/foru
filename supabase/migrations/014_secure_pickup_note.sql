-- ============================================================================
-- LOOPA — Isolated Private Pickup Instructions, Anti-Bypass Trigger & Strict RLS
-- Note: Indexed as 014_ because 013_marketplace_sorting_indexes.sql exists.
-- ============================================================================

-- 1. Create Isolated Table public.item_pickup_instructions
CREATE TABLE IF NOT EXISTS public.item_pickup_instructions (
  item_id UUID PRIMARY KEY REFERENCES public.items(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pickup_note TEXT NOT NULL CHECK (char_length(trim(pickup_note)) BETWEEN 1 AND 300),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_item_pickup_instructions_owner
  ON public.item_pickup_instructions (owner_id);

DROP TRIGGER IF EXISTS trg_item_pickup_instructions_updated ON public.item_pickup_instructions;
CREATE TRIGGER trg_item_pickup_instructions_updated
  BEFORE UPDATE ON public.item_pickup_instructions
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. Server-Side Anti-Bypass Content Trigger (validate_pickup_note_content)
CREATE OR REPLACE FUNCTION public.validate_pickup_note_content()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw TEXT := COALESCE(NEW.pickup_note, '');
  v_norm_digits TEXT;
  v_lower TEXT;
  v_collapsed TEXT;
BEGIN
  NEW.pickup_note := trim(v_raw);

  IF char_length(NEW.pickup_note) < 1 OR char_length(NEW.pickup_note) > 300 THEN
    RAISE EXCEPTION 'Pickup note must be between 1 and 300 characters.' USING ERRCODE = '22023';
  END IF;

  -- Normalize Arabic-Indic digits (٠-٩) & Persian digits (۰-۹) -> ASCII 0-9
  v_norm_digits := translate(
    NEW.pickup_note,
    '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹',
    '01234567890123456789'
  );

  -- Strip zero-width & directional invisible control chars
  v_norm_digits := regexp_replace(v_norm_digits, '[' || chr(8203) || '-' || chr(8207) || chr(65279) || chr(173) || ']', '', 'g');
  v_lower := lower(v_norm_digits);

  -- Collapse whitespace, dots, dashes, slashes, underscores, and parentheses
  v_collapsed := regexp_replace(v_lower, '[\s.\-_/\\()\[\]{},:;]+', '', 'g');

  -- Detect Moroccan phone numbers (05/06/07/+212/00212), even obfuscated (e.g. 0 6 . 1 2 - 3 4 - 5 6 - 7 8)
  IF v_collapsed ~ '(^|[^0-9])(0[567][0-9]{8}|(\+|00)?212[567][0-9]{8})([^0-9]|$)'
     OR v_collapsed ~ '(^|[^0-9])0[567][0-9]{6,10}([^0-9]|$)'
     OR v_lower ~ '(?:\+?212|00212)[\s.\-_/()]*[567][\s.\-_/()0-9]{6,}' THEN
    RAISE EXCEPTION 'Pickup note cannot include phone numbers. Use LOOPA in-app chat after confirmation.' USING ERRCODE = '22023';
  END IF;

  -- Detect external contact apps, links, and social handles
  IF v_lower ~ '(?:whatsapp|watsap|whatsap|wtsap|wa\.me|telegram|telegrame|t\.me|instagram|instagr\.am|facebook|fb\.com)'
     OR v_collapsed ~ '(?:whatsapp|watsap|whatsap|wtsap|wame|telegram|tme|instagram|instagr|facebook|fbcom)'
     OR v_lower ~ '(?:^|\s)@[a-z0-9_.]{3,30}\b'
     OR v_lower ~ '(?:واتساب|واتس|وتساب|تيليغرام|تليغرام|انستا|انستغرام|انستقرام|فيسبوك)' THEN
    RAISE EXCEPTION 'Pickup note cannot include WhatsApp, Telegram, social handles, or external links.' USING ERRCODE = '22023';
  END IF;

  -- Detect off-platform bypass / cash-outside phrases
  IF v_lower ~ '(?:hors\s+site|hors\s+plateforme|hors\s+loopa|sans\s+commission|sans\s+frais|pay\s+cash\s+outside|cash\s+outside|outside\s+loopa)'
     OR v_lower ~ '(?:بدون عمولة|بلا عمولة|خارج الموقع|خارج المنصة|كاش خارج|خارج لووبا)' THEN
    RAISE EXCEPTION 'Pickup note cannot suggest off-platform payments or bypassing LOOPA fees.' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_pickup_note_content ON public.item_pickup_instructions;
CREATE TRIGGER trg_validate_pickup_note_content
  BEFORE INSERT OR UPDATE ON public.item_pickup_instructions
  FOR EACH ROW EXECUTE FUNCTION public.validate_pickup_note_content();

-- 3. Safe Backfill & Drop Legacy Public Pickup Note Columns from public.items
DO $$
DECLARE
  v_col TEXT;
  v_rec RECORD;
BEGIN
  FOREACH v_col IN ARRAY ARRAY['pickup_note', 'pickup_instructions', 'private_pickup_notes']
  LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'items'
        AND column_name = v_col
    ) THEN
      FOR v_rec IN EXECUTE format(
        'SELECT id, owner_id, left(trim(%I), 300) AS note_txt FROM public.items WHERE %I IS NOT NULL AND trim(%I) <> ''''',
        v_col, v_col, v_col
      )
      LOOP
        BEGIN
          INSERT INTO public.item_pickup_instructions (item_id, owner_id, pickup_note)
          VALUES (v_rec.id, v_rec.owner_id, v_rec.note_txt)
          ON CONFLICT (item_id) DO NOTHING;
        EXCEPTION WHEN OTHERS THEN
          -- Skip legacy rows that fail validation without aborting migration
          NULL;
        END;
      END LOOP;

      EXECUTE format('ALTER TABLE public.items DROP COLUMN IF EXISTS %I CASCADE', v_col);
    END IF;
  END LOOP;
END;
$$;

-- Also migrate valid legacy notes from item_private_locations.private_pickup_notes if present
DO $$
DECLARE
  v_rec RECORD;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'item_private_locations'
      AND column_name = 'private_pickup_notes'
  ) THEN
    FOR v_rec IN
      SELECT item_id, owner_id, left(trim(private_pickup_notes), 300) AS note_txt
      FROM public.item_private_locations
      WHERE private_pickup_notes IS NOT NULL AND trim(private_pickup_notes) <> ''
    LOOP
      BEGIN
        INSERT INTO public.item_pickup_instructions (item_id, owner_id, pickup_note)
        VALUES (v_rec.item_id, v_rec.owner_id, v_rec.note_txt)
        ON CONFLICT (item_id) DO NOTHING;
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END LOOP;
  END IF;
END;
$$;

-- Keep get_confirmed_booking_pickup_details aligned with item_pickup_instructions
CREATE OR REPLACE FUNCTION public.get_confirmed_booking_pickup_details(p_booking_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_booking public.bookings%ROWTYPE;
  v_priv public.item_private_locations%ROWTYPE;
  v_pickup_note TEXT := '';
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking not found');
  END IF;

  IF v_uid NOT IN (v_booking.renter_id, v_booking.owner_id)
     AND NOT public.is_admin()
     AND NOT EXISTS (
       SELECT 1
       FROM public.group_rentals gr
       JOIN public.group_rental_participants grp ON grp.group_rental_id = gr.id
       WHERE gr.booking_id = v_booking.id
         AND gr.status = 'confirmed'
         AND grp.user_id = v_uid
         AND grp.status = 'paid'
     ) THEN
    RETURN jsonb_build_object('ok', false, 'code', 403, 'error', '403 Forbidden');
  END IF;

  IF v_booking.status NOT IN ('confirmed', 'handover_verified', 'active', 'return_verified', 'completed') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Exact pickup location unlocks after booking confirmation.');
  END IF;

  SELECT * INTO v_priv FROM public.item_private_locations WHERE item_id = v_booking.item_id;
  SELECT COALESCE(ipi.pickup_note, '') INTO v_pickup_note
  FROM public.item_pickup_instructions ipi
  WHERE ipi.item_id = v_booking.item_id;

  RETURN jsonb_build_object(
    'ok', true,
    'exact_lat', v_priv.exact_lat,
    'exact_lng', v_priv.exact_lng,
    'private_pickup_notes', COALESCE(NULLIF(v_pickup_note, ''), v_priv.private_pickup_notes, '')
  );
END;
$$;

-- 4. Strict Row Level Security (RLS) on public.item_pickup_instructions
ALTER TABLE public.item_pickup_instructions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.item_pickup_instructions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.item_pickup_instructions TO authenticated;

DROP POLICY IF EXISTS "Pickup instructions readable by owner or confirmed renter" ON public.item_pickup_instructions;
CREATE POLICY "Pickup instructions readable by owner or confirmed renter"
  ON public.item_pickup_instructions
  FOR SELECT
  TO authenticated
  USING (
    owner_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.bookings b
      WHERE b.item_id = item_pickup_instructions.item_id
        AND b.renter_id = auth.uid()
        AND b.status IN ('confirmed', 'active')
    )
    OR EXISTS (
      SELECT 1
      FROM public.bookings b
      JOIN public.group_rentals gr ON gr.booking_id = b.id
      JOIN public.group_rental_participants grp ON grp.group_rental_id = gr.id
      WHERE b.item_id = item_pickup_instructions.item_id
        AND b.status IN ('confirmed', 'active')
        AND gr.status = 'confirmed'
        AND grp.user_id = auth.uid()
        AND grp.status = 'paid'
    )
  );

DROP POLICY IF EXISTS "Owners insert pickup instructions when active" ON public.item_pickup_instructions;
CREATE POLICY "Owners insert pickup instructions when active"
  ON public.item_pickup_instructions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    owner_id = auth.uid()
    AND public.is_user_active(auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.items i
      WHERE i.id = item_pickup_instructions.item_id
        AND i.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Owners update pickup instructions when active" ON public.item_pickup_instructions;
CREATE POLICY "Owners update pickup instructions when active"
  ON public.item_pickup_instructions
  FOR UPDATE
  TO authenticated
  USING (
    owner_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.items i
      WHERE i.id = item_pickup_instructions.item_id
        AND i.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    owner_id = auth.uid()
    AND public.is_user_active(auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.items i
      WHERE i.id = item_pickup_instructions.item_id
        AND i.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Owners delete pickup instructions" ON public.item_pickup_instructions;
CREATE POLICY "Owners delete pickup instructions"
  ON public.item_pickup_instructions
  FOR DELETE
  TO authenticated
  USING (
    owner_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.items i
      WHERE i.id = item_pickup_instructions.item_id
        AND i.owner_id = auth.uid()
    )
  );

NOTIFY pgrst, 'reload schema';

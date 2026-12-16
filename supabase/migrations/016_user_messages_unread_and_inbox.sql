-- ============================================================================
-- LOOPA — User Messages Inbox Unread Tracking & Newest-First Sorting
-- Keeps Admin Stealth Read Mode intact (never touches is_read/read_at for admin threads)
-- ============================================================================

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS user_is_read BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS user_read_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_messages_user_unread
  ON public.messages (receiver_id, conversation_id, user_is_read)
  WHERE user_is_read = FALSE AND is_blocked = FALSE;

-- Backfill user_is_read cleanly:
-- 1) Any message already marked is_read=TRUE
-- 2) Any message where the receiver subsequently sent a message in the same conversation
UPDATE public.messages m
SET
  user_is_read = TRUE,
  user_read_at = COALESCE(m.user_read_at, m.read_at, m.created_at)
WHERE m.user_is_read = FALSE
  AND (
    m.is_read = TRUE
    OR EXISTS (
      SELECT 1
      FROM public.messages r
      WHERE r.conversation_id = m.conversation_id
        AND r.sender_id = m.receiver_id
        AND r.created_at >= m.created_at
    )
  );

-- Update enforce_message_admin_privacy to initialize user_is_read on INSERT cleanly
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

  -- Users never see "Seen" receipts in admin threads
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

    IF NEW.conversation_id IS NOT NULL AND COALESCE(NEW.is_blocked, FALSE) = FALSE THEN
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

-- User-facing RPC: fetch all conversations for auth.uid() sorted newest-first with unread counts
CREATE OR REPLACE FUNCTION public.get_user_chat_inbox()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_rows JSONB := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  WITH user_convs AS (
    SELECT
      c.id AS conversation_id,
      c.kind,
      c.booking_id,
      c.is_admin_thread,
      CASE WHEN c.participant_a = v_uid THEN c.participant_b ELSE c.participant_a END AS other_user_id,
      c.last_message_at,
      c.last_message_content,
      c.last_message_sender_id,
      c.created_at
    FROM public.conversations c
    WHERE v_uid IN (c.participant_a, c.participant_b)
  ),
  latest_msg AS (
    SELECT DISTINCT ON (m.conversation_id)
      m.conversation_id,
      m.sender_id,
      CASE WHEN left(m.content, 5) = '[IMG]' THEN '[IMG]' ELSE left(trim(m.content), 200) END AS content_preview,
      m.created_at
    FROM public.messages m
    WHERE COALESCE(m.is_blocked, FALSE) = FALSE
    ORDER BY m.conversation_id, m.created_at DESC
  ),
  unread_agg AS (
    SELECT
      m.conversation_id,
      COUNT(*)::INTEGER AS unread_count
    FROM public.messages m
    WHERE m.receiver_id = v_uid
      AND COALESCE(m.is_blocked, FALSE) = FALSE
      AND COALESCE(m.user_is_read, FALSE) = FALSE
    GROUP BY m.conversation_id
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'conversation_id', uc.conversation_id,
        'kind', uc.kind,
        'booking_id', uc.booking_id,
        'is_admin_thread', uc.is_admin_thread,
        'other_user_id', uc.other_user_id,
        'last_message_content', COALESCE(NULLIF(lm.content_preview, ''), uc.last_message_content, ''),
        'last_message_sender_id', COALESCE(lm.sender_id, uc.last_message_sender_id),
        'last_message_at', COALESCE(lm.created_at, uc.last_message_at, uc.created_at),
        'unread_count', COALESCE(ua.unread_count, 0)
      )
      ORDER BY COALESCE(lm.created_at, uc.last_message_at, uc.created_at) DESC
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM user_convs uc
  LEFT JOIN latest_msg lm ON lm.conversation_id = uc.conversation_id
  LEFT JOIN unread_agg ua ON ua.conversation_id = uc.conversation_id;

  RETURN v_rows;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_user_chat_inbox() TO authenticated;

-- User-facing RPC: mark incoming messages in a conversation as read for the user's inbox
-- Preserves Admin Stealth Read Mode (does NOT alter is_read/read_at on admin messages)
CREATE OR REPLACE FUNCTION public.user_mark_conversation_read(
  p_conversation_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_marked_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL OR p_conversation_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'marked_count', 0);
  END IF;

  UPDATE public.messages m
  SET
    user_is_read = TRUE,
    user_read_at = NOW()
  WHERE m.conversation_id = p_conversation_id
    AND m.receiver_id = v_uid
    AND COALESCE(m.is_blocked, FALSE) = FALSE
    AND COALESCE(m.user_is_read, FALSE) = FALSE;

  GET DIAGNOSTICS v_marked_count = ROW_COUNT;

  UPDATE public.notifications n
  SET is_read = TRUE
  WHERE n.user_id = v_uid
    AND n.is_read = FALSE
    AND n.type = 'chat'
    AND n.payload->>'conversation_id' = p_conversation_id::TEXT;

  RETURN jsonb_build_object('ok', true, 'marked_count', v_marked_count);
END;
$$;

GRANT EXECUTE ON FUNCTION public.user_mark_conversation_read(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';

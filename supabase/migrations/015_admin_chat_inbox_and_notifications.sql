-- ============================================================================
-- LOOPA — Admin Chat Inbox (Recent-First Sorting, Unread Tracking) &
-- Sender-Aware Admin Notifications (Preserving Stealth Read Mode)
-- ============================================================================

-- 1. Extend conversations & messages for Admin unread state and fast sorting
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS last_message_content TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS last_message_sender_id UUID;

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS admin_is_read BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS admin_read_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_messages_conv_created
  ON public.messages (conversation_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_admin_unread
  ON public.messages (conversation_id, sender_id, admin_is_read)
  WHERE admin_is_read = FALSE AND is_blocked = FALSE;

CREATE INDEX IF NOT EXISTS idx_conversations_admin_last_msg
  ON public.conversations (is_admin_thread, last_message_at DESC);

-- Backfill conversation preview metadata from latest non-blocked message
UPDATE public.conversations c
SET
  last_message_content = COALESCE(
    (
      SELECT CASE WHEN left(m.content, 5) = '[IMG]' THEN '[IMG]' ELSE left(trim(m.content), 200) END
      FROM public.messages m
      WHERE m.conversation_id = c.id AND COALESCE(m.is_blocked, FALSE) = FALSE
      ORDER BY m.created_at DESC
      LIMIT 1
    ),
    ''
  ),
  last_message_sender_id = (
    SELECT m.sender_id
    FROM public.messages m
    WHERE m.conversation_id = c.id AND COALESCE(m.is_blocked, FALSE) = FALSE
    ORDER BY m.created_at DESC
    LIMIT 1
  ),
  last_message_at = COALESCE(
    (
      SELECT m.created_at
      FROM public.messages m
      WHERE m.conversation_id = c.id AND COALESCE(m.is_blocked, FALSE) = FALSE
      ORDER BY m.created_at DESC
      LIMIT 1
    ),
    c.last_message_at
  );

-- Backfill admin_is_read for existing messages:
-- Mark admin-sent messages and any user messages already replied to by an admin as read
UPDATE public.messages m
SET
  admin_is_read = TRUE,
  admin_read_at = COALESCE(m.admin_read_at, m.created_at)
WHERE m.admin_is_read = FALSE
  AND (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = m.sender_id AND p.role = 'admin')
    OR EXISTS (
      SELECT 1
      FROM public.messages r
      JOIN public.profiles rp ON rp.id = r.sender_id
      WHERE r.conversation_id = m.conversation_id
        AND rp.role = 'admin'
        AND r.created_at >= m.created_at
    )
  );

-- 2. Keep strict Stealth Read Mode for users while maintaining Admin inbox metadata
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

-- 3. Sender-aware notifications on message insert (resolves real sender profile & deep link)
CREATE OR REPLACE FUNCTION public.notify_on_message_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender_full_name TEXT := '';
  v_sender_business_name TEXT := '';
  v_sender_email TEXT := '';
  v_sender_avatar TEXT := '';
  v_sender_role TEXT := 'user';
  v_receiver_role TEXT := 'user';
  v_sender_is_admin BOOLEAN := FALSE;
  v_receiver_is_admin BOOLEAN := FALSE;
  v_sender_name TEXT := 'LOOPA Member';
  v_preview TEXT := '';
  v_title TEXT := '';
  v_target_url TEXT := '/dashboard?tab=messages';
BEGIN
  IF NEW.receiver_id IS NULL OR NEW.receiver_id = NEW.sender_id OR COALESCE(NEW.is_blocked, FALSE) THEN
    RETURN NEW;
  END IF;

  SELECT
    COALESCE(full_name, ''),
    COALESCE(business_name, ''),
    COALESCE(email, ''),
    COALESCE(avatar_url, ''),
    COALESCE(role, 'user')
  INTO
    v_sender_full_name,
    v_sender_business_name,
    v_sender_email,
    v_sender_avatar,
    v_sender_role
  FROM public.profiles
  WHERE id = NEW.sender_id;

  SELECT COALESCE(role, 'user')
  INTO v_receiver_role
  FROM public.profiles
  WHERE id = NEW.receiver_id;

  v_sender_is_admin := (v_sender_role = 'admin');
  v_receiver_is_admin := (v_receiver_role = 'admin');

  IF v_sender_is_admin THEN
    v_sender_name := 'LOOPA Support';
    v_title := 'Message from LOOPA Support';
  ELSE
    v_sender_name := COALESCE(
      NULLIF(trim(v_sender_full_name), ''),
      NULLIF(trim(v_sender_business_name), ''),
      NULLIF(split_part(trim(v_sender_email), '@', 1), ''),
      'LOOPA Member'
    );
    v_title := format('%s sent you a message', v_sender_name);
  END IF;

  v_preview := CASE
    WHEN left(COALESCE(NEW.content, ''), 5) = '[IMG]' THEN 'Sent an image attachment'
    ELSE left(trim(COALESCE(NEW.content, '')), 120)
  END;

  IF v_receiver_is_admin THEN
    v_target_url := format(
      '/admin?tab=chat&user=%s%s',
      NEW.sender_id,
      CASE WHEN NEW.conversation_id IS NOT NULL THEN format('&conv=%s', NEW.conversation_id) ELSE '' END
    );
  ELSE
    v_target_url := format(
      '/dashboard?tab=messages%s',
      CASE WHEN NEW.conversation_id IS NOT NULL THEN format('&conv=%s', NEW.conversation_id) ELSE '' END
    );
  END IF;

  BEGIN
    INSERT INTO public.notifications (
      user_id,
      title,
      body,
      message,
      type,
      link,
      action_url,
      payload
    )
    VALUES (
      NEW.receiver_id,
      v_title,
      v_preview,
      v_preview,
      'chat',
      v_target_url,
      v_target_url,
      jsonb_build_object(
        'sender_id', NEW.sender_id,
        'sender_name', v_sender_name,
        'sender_avatar_url', v_sender_avatar,
        'conversation_id', NEW.conversation_id,
        'booking_id', NEW.booking_id,
        'message_id', NEW.id,
        'message_preview', v_preview,
        'is_sender_admin', v_sender_is_admin
      )
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN NEW;
END;
$$;

-- 4. Admin-only RPC to mark a conversation's incoming user messages & chat alerts as read
-- Never modifies is_read / read_at so Stealth Read Mode stays strictly enforced for users.
CREATE OR REPLACE FUNCTION public.admin_mark_conversation_read(
  p_conversation_id UUID DEFAULT NULL,
  p_user_id UUID DEFAULT NULL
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
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required' USING ERRCODE = '42501';
  END IF;

  IF p_conversation_id IS NULL AND p_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'conversation_id or user_id is required');
  END IF;

  UPDATE public.messages m
  SET
    admin_is_read = TRUE,
    admin_read_at = NOW()
  WHERE COALESCE(m.admin_is_read, FALSE) = FALSE
    AND COALESCE(m.is_blocked, FALSE) = FALSE
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = m.sender_id AND p.role = 'admin'
    )
    AND (
      (p_conversation_id IS NOT NULL AND m.conversation_id = p_conversation_id)
      OR (
        p_user_id IS NOT NULL
        AND m.sender_id = p_user_id
        AND (
          m.receiver_id = v_uid
          OR EXISTS (
            SELECT 1 FROM public.conversations c
            WHERE c.id = m.conversation_id AND c.is_admin_thread = TRUE
          )
        )
      )
    );

  GET DIAGNOSTICS v_marked_count = ROW_COUNT;

  UPDATE public.notifications n
  SET is_read = TRUE
  WHERE n.user_id = v_uid
    AND n.is_read = FALSE
    AND n.type = 'chat'
    AND (
      (p_conversation_id IS NOT NULL AND n.payload->>'conversation_id' = p_conversation_id::TEXT)
      OR (p_user_id IS NOT NULL AND n.payload->>'sender_id' = p_user_id::TEXT)
    );

  RETURN jsonb_build_object('ok', true, 'marked_count', v_marked_count);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_mark_conversation_read(UUID, UUID) TO authenticated;

-- 5. Admin-only RPC returning all support conversations sorted newest-first with unread counts
CREATE OR REPLACE FUNCTION public.get_admin_chat_inbox()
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
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required' USING ERRCODE = '42501';
  END IF;

  WITH admin_convs AS (
    SELECT
      c.id AS conversation_id,
      CASE
        WHEN pa.role = 'admin' AND COALESCE(pb.role, 'user') <> 'admin' THEN c.participant_b
        WHEN pb.role = 'admin' AND COALESCE(pa.role, 'user') <> 'admin' THEN c.participant_a
        WHEN c.participant_a = v_uid THEN c.participant_b
        ELSE c.participant_a
      END AS user_id,
      c.last_message_at,
      c.last_message_content,
      c.last_message_sender_id,
      c.created_at
    FROM public.conversations c
    LEFT JOIN public.profiles pa ON pa.id = c.participant_a
    LEFT JOIN public.profiles pb ON pb.id = c.participant_b
    WHERE c.is_admin_thread = TRUE
       OR pa.role = 'admin'
       OR pb.role = 'admin'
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
    LEFT JOIN public.profiles sp ON sp.id = m.sender_id
    WHERE COALESCE(m.is_blocked, FALSE) = FALSE
      AND COALESCE(m.admin_is_read, FALSE) = FALSE
      AND COALESCE(sp.role, 'user') <> 'admin'
    GROUP BY m.conversation_id
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'conversation_id', ac.conversation_id,
        'user_id', ac.user_id,
        'full_name', COALESCE(u.full_name, ''),
        'business_name', COALESCE(u.business_name, ''),
        'email', COALESCE(u.email, ''),
        'avatar_url', COALESCE(u.avatar_url, ''),
        'city', COALESCE(u.city, ''),
        'account_status', COALESCE(u.account_status, 'active'),
        'last_message_content', COALESCE(NULLIF(lm.content_preview, ''), ac.last_message_content, ''),
        'last_message_sender_id', COALESCE(lm.sender_id, ac.last_message_sender_id),
        'last_message_at', COALESCE(lm.created_at, ac.last_message_at, ac.created_at),
        'unread_count', COALESCE(ua.unread_count, 0)
      )
      ORDER BY COALESCE(lm.created_at, ac.last_message_at, ac.created_at) DESC
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM admin_convs ac
  JOIN public.profiles u ON u.id = ac.user_id
  LEFT JOIN latest_msg lm ON lm.conversation_id = ac.conversation_id
  LEFT JOIN unread_agg ua ON ua.conversation_id = ac.conversation_id
  WHERE COALESCE(u.role, 'user') <> 'admin';

  RETURN v_rows;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_chat_inbox() TO authenticated;

NOTIFY pgrst, 'reload schema';

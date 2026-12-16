-- ============================================================================
-- Migration 020: Progressive 3-Strike AI Moderation, Admin Alerts, & Table Grants
-- 1. Grants missing SELECT/INSERT/UPDATE permissions on `moderation_incidents` and
--    `suspension_appeals` to `authenticated` (enforced strictly by RLS policies).
-- 2. Updates `apply_chat_moderation_penalty` to issue progressive warnings
--    (Strike 1/3, Final Warning 2/3) before suspending at Strike 3, AND notifies
--    all Admin users immediately in `public.notifications` (bell + realtime).
-- 3. Notifies Admin users automatically when a new appeal is submitted.
-- 4. Restores accounts falsely suspended by the pre-fix "SEND UR NUMBER OF OTP" bug.
-- ============================================================================

GRANT SELECT, UPDATE ON public.moderation_incidents TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.suspension_appeals TO authenticated;

CREATE OR REPLACE FUNCTION public.apply_chat_moderation_penalty(
  p_conversation_id UUID,
  p_sender_id UUID,
  p_receiver_id UUID,
  p_violation_type TEXT,
  p_severity TEXT,
  p_involved_parties TEXT,
  p_original_content TEXT,
  p_ai_provider TEXT,
  p_ai_confidence NUMERIC,
  p_ai_reasoning TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_targets UUID[];
  v_uid UUID;
  v_prof public.profiles%ROWTYPE;
  v_new_strikes INTEGER;
  v_new_status TEXT;
  v_new_until TIMESTAMPTZ;
  v_reason TEXT;
  v_action_taken TEXT := 'warned_strike_1_of_3';
  v_incident_id UUID;
  v_outcomes JSONB := '[]'::jsonb;
  v_max_strikes CONSTANT INTEGER := 3;
BEGIN
  IF p_involved_parties = 'both_users' AND p_receiver_id IS NOT NULL AND p_receiver_id <> p_sender_id THEN
    v_targets := ARRAY[p_sender_id, p_receiver_id];
  ELSE
    v_targets := ARRAY[p_sender_id];
  END IF;

  PERFORM set_config('app.bypass_profile_guard', '1', true);

  FOREACH v_uid IN ARRAY v_targets
  LOOP
    SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;
    IF NOT FOUND OR v_prof.role = 'admin' THEN
      CONTINUE;
    END IF;

    v_new_strikes := COALESCE(v_prof.violation_strikes, 0) + 1;
    v_reason := COALESCE(NULLIF(trim(p_ai_reasoning), ''), format('LOOPA Safety Violation (%s)', p_violation_type));

    IF v_new_strikes >= 4 THEN
      v_new_status := 'banned';
      v_new_until := NULL;
      v_action_taken := 'banned';
    ELSIF p_severity = 'critical' OR v_new_strikes >= v_max_strikes THEN
      v_new_status := 'suspended';
      v_new_until := NOW() + INTERVAL '7 days';
      v_action_taken := CASE WHEN p_severity = 'critical' THEN 'suspended_critical' ELSE 'suspended_7d' END;
    ELSE
      v_new_status := 'warned';
      v_new_until := NULL;
      v_action_taken := format('warned_strike_%s_of_%s', v_new_strikes, v_max_strikes);
    END IF;

    UPDATE public.profiles
    SET
      account_status = v_new_status,
      violation_strikes = v_new_strikes,
      suspended_until = v_new_until,
      suspension_reason = CASE WHEN v_new_status IN ('suspended', 'banned') THEN v_reason ELSE suspension_reason END
    WHERE id = v_uid;

    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    VALUES (
      v_uid,
      CASE
        WHEN v_new_status = 'banned' THEN 'Account Permanently Banned'
        WHEN v_new_status = 'suspended' THEN format('Account Suspended (7 Days — %s/%s Strikes)', v_new_strikes, v_max_strikes)
        WHEN v_new_strikes = 2 THEN 'Final Safety Warning (2/3) — Next Violation Suspends'
        ELSE format('LOOPA Safety Warning (%s/%s)', v_new_strikes, v_max_strikes)
      END,
      CASE
        WHEN v_new_status IN ('suspended', 'banned') THEN v_reason
        ELSE format('%s (Warning %s of %s — repeating this will suspend your account).', v_reason, v_new_strikes, v_max_strikes)
      END,
      CASE
        WHEN v_new_status IN ('suspended', 'banned') THEN v_reason
        ELSE format('%s (Warning %s of %s — repeating this will suspend your account).', v_reason, v_new_strikes, v_max_strikes)
      END,
      CASE
        WHEN v_new_status = 'banned' THEN 'account_banned'
        WHEN v_new_status = 'suspended' THEN 'account_suspended'
        ELSE 'moderation_warning'
      END,
      CASE WHEN v_new_status IN ('suspended', 'banned') THEN '/account-suspended' ELSE '/dashboard?tab=messages' END,
      CASE WHEN v_new_status IN ('suspended', 'banned') THEN '/account-suspended' ELSE '/dashboard?tab=messages' END,
      jsonb_build_object(
        'violation_type', p_violation_type,
        'severity', p_severity,
        'strikes', v_new_strikes,
        'max_strikes', v_max_strikes,
        'account_status', v_new_status,
        'suspended_until', v_new_until
      )
    );

    v_outcomes := v_outcomes || jsonb_build_array(
      jsonb_build_object(
        'user_id', v_uid,
        'account_status', v_new_status,
        'strikes', v_new_strikes,
        'max_strikes', v_max_strikes,
        'suspended_until', v_new_until
      )
    );
  END LOOP;

  -- Freeze conversation only on confirmed critical/mutual abuse (strike 3+ or critical)
  IF p_involved_parties = 'both_users' AND p_conversation_id IS NOT NULL AND p_severity = 'critical' THEN
    UPDATE public.conversations
    SET
      is_frozen = TRUE,
      frozen_reason = COALESCE(NULLIF(trim(p_ai_reasoning), ''), 'Mutual off-platform bypass detected.')
    WHERE id = p_conversation_id;
  ELSIF p_involved_parties = 'sender_only' AND p_receiver_id IS NOT NULL AND p_receiver_id <> p_sender_id THEN
    INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
    VALUES (
      p_receiver_id,
      'LOOPA Shield Removed an Unsafe Message',
      'A message attempting off-platform contact or inappropriate content was removed. Your account remains safe — always stay on LOOPA for Escrow protection.',
      'A message attempting off-platform contact or inappropriate content was removed. Your account remains safe — always stay on LOOPA for Escrow protection.',
      'moderation_warning',
      '/dashboard?tab=messages',
      '/dashboard?tab=messages',
      jsonb_build_object('conversation_id', p_conversation_id, 'protected_innocent_user', true)
    );
  END IF;

  INSERT INTO public.moderation_incidents (
    conversation_id,
    sender_id,
    receiver_id,
    violation_type,
    severity,
    involved_parties,
    original_content,
    ai_provider,
    ai_confidence,
    ai_reasoning,
    action_taken
  )
  VALUES (
    p_conversation_id,
    p_sender_id,
    p_receiver_id,
    CASE WHEN p_violation_type IN ('none', 'profanity', 'off_platform_bypass', 'mutual_collusion', 'harassment')
      THEN p_violation_type ELSE 'off_platform_bypass' END,
    CASE WHEN p_severity IN ('low', 'medium', 'high', 'critical')
      THEN p_severity ELSE 'medium' END,
    CASE WHEN p_involved_parties = 'both_users' THEN 'both_users' ELSE 'sender_only' END,
    COALESCE(p_original_content, ''),
    COALESCE(NULLIF(trim(p_ai_provider), ''), 'regex'),
    LEAST(1.000, GREATEST(0.000, COALESCE(p_ai_confidence, 1.000))),
    COALESCE(p_ai_reasoning, ''),
    v_action_taken
  )
  RETURNING id INTO v_incident_id;

  -- Alert all Admin accounts in Notification Bell & realtime feed
  INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
  SELECT
    adm.id,
    CASE
      WHEN v_action_taken = 'banned' THEN 'AI Shield: Account Banned'
      WHEN v_action_taken IN ('suspended_7d', 'suspended_critical') THEN 'AI Shield: User Auto-Suspended (7d)'
      ELSE format('AI Shield: %s Flagged', upper(replace(COALESCE(p_violation_type, 'policy'), '_', ' ')))
    END,
    format(
      '%s — Action: %s | %s',
      COALESCE(
        (SELECT COALESCE(NULLIF(trim(full_name), ''), email, p_sender_id::text) FROM public.profiles WHERE id = p_sender_id),
        p_sender_id::text
      ),
      v_action_taken,
      LEFT(COALESCE(NULLIF(trim(p_ai_reasoning), ''), p_original_content, ''), 120)
    ),
    format(
      '%s — Action: %s | %s',
      COALESCE(
        (SELECT COALESCE(NULLIF(trim(full_name), ''), email, p_sender_id::text) FROM public.profiles WHERE id = p_sender_id),
        p_sender_id::text
      ),
      v_action_taken,
      LEFT(COALESCE(NULLIF(trim(p_ai_reasoning), ''), p_original_content, ''), 120)
    ),
    'moderation',
    '/admin?tab=chat-moderation',
    '/admin?tab=chat-moderation',
    jsonb_build_object(
      'incident_id', v_incident_id,
      'sender_id', p_sender_id,
      'violation_type', p_violation_type,
      'severity', p_severity,
      'action_taken', v_action_taken
    )
  FROM public.profiles adm
  WHERE adm.role = 'admin';

  RETURN jsonb_build_object(
    'ok', true,
    'incident_id', v_incident_id,
    'action_taken', v_action_taken,
    'involved_parties', p_involved_parties,
    'outcomes', v_outcomes
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_admins_on_suspension_appeal()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_label TEXT;
BEGIN
  SELECT COALESCE(NULLIF(trim(full_name), ''), email, NEW.user_id::text)
  INTO v_user_label
  FROM public.profiles
  WHERE id = NEW.user_id;

  INSERT INTO public.notifications (user_id, title, body, message, type, link, action_url, payload)
  SELECT
    adm.id,
    'New Suspension Appeal Submitted',
    format('%s submitted an appeal: %s', COALESCE(v_user_label, 'User'), LEFT(COALESCE(NEW.appeal_message, ''), 120)),
    format('%s submitted an appeal: %s', COALESCE(v_user_label, 'User'), LEFT(COALESCE(NEW.appeal_message, ''), 120)),
    'moderation',
    '/admin?tab=chat-moderation',
    '/admin?tab=chat-moderation',
    jsonb_build_object('appeal_id', NEW.id, 'user_id', NEW.user_id)
  FROM public.profiles adm
  WHERE adm.role = 'admin';

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admins_on_suspension_appeal ON public.suspension_appeals;
CREATE TRIGGER trg_notify_admins_on_suspension_appeal
AFTER INSERT ON public.suspension_appeals
FOR EACH ROW
EXECUTE FUNCTION public.notify_admins_on_suspension_appeal();

-- One-time remediation: reinstate any user falsely suspended on 1 strike for asking an OTP code
DO $$
BEGIN
  PERFORM set_config('app.bypass_profile_guard', '1', true);

  UPDATE public.profiles p
  SET
    account_status = 'active',
    violation_strikes = 0,
    suspended_until = NULL,
    suspension_reason = ''
  WHERE p.account_status = 'suspended'
    AND COALESCE(p.violation_strikes, 0) <= 1
    AND EXISTS (
      SELECT 1
      FROM public.moderation_incidents mi
      WHERE mi.sender_id = p.id
        AND mi.original_content ~* 'otp'
        AND mi.original_content !~* '(whatsapp|wa\.me|t\.me|instagram|0[567]\d{8}|\+212)'
    );

  UPDATE public.moderation_incidents
  SET action_taken = 'reversed_false_otp_positive'
  WHERE original_content ~* 'otp'
    AND original_content !~* '(whatsapp|wa\.me|t\.me|instagram|0[567]\d{8}|\+212)'
    AND action_taken = 'suspended_7d';
END $$;

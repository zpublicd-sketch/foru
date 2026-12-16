-- ============================================================================
-- LOOPA — Clear Context-Rich Review Notifications (Profile vs Listing)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sync_profile_rating_avg()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target UUID;
  v_avg NUMERIC(3, 2);
  v_rev_full_name TEXT := '';
  v_rev_business_name TEXT := '';
  v_rev_email TEXT := '';
  v_rev_avatar TEXT := '';
  v_reviewer_name TEXT := 'A LOOPA member';
  v_item_title TEXT := '';
  v_review_target TEXT := 'profile';
  v_target_url TEXT := '';
  v_title TEXT := '';
  v_body TEXT := '';
  v_comment TEXT := '';
BEGIN
  v_target := COALESCE(NEW.reviewee_id, OLD.reviewee_id);
  IF v_target IS NOT NULL THEN
    SELECT COALESCE(ROUND(AVG(rating)::numeric, 2), 5.00)
    INTO v_avg
    FROM public.reviews
    WHERE reviewee_id = v_target;

    PERFORM set_config('app.bypass_profile_guard', '1', true);
    UPDATE public.profiles SET rating_avg = v_avg WHERE id = v_target;
  END IF;

  IF TG_OP = 'INSERT' AND NEW.reviewee_id IS NOT NULL AND NEW.reviewee_id <> NEW.reviewer_id THEN
    SELECT
      COALESCE(full_name, ''),
      COALESCE(business_name, ''),
      COALESCE(email, ''),
      COALESCE(avatar_url, '')
    INTO
      v_rev_full_name,
      v_rev_business_name,
      v_rev_email,
      v_rev_avatar
    FROM public.profiles
    WHERE id = NEW.reviewer_id;

    v_reviewer_name := COALESCE(
      NULLIF(trim(v_rev_full_name), ''),
      NULLIF(trim(v_rev_business_name), ''),
      NULLIF(split_part(trim(v_rev_email), '@', 1), ''),
      'A LOOPA member'
    );

    IF NEW.item_id IS NOT NULL THEN
      SELECT COALESCE(title, '') INTO v_item_title FROM public.items WHERE id = NEW.item_id;
    END IF;

    IF COALESCE(NEW.review_type, 'booking') = 'profile' OR NEW.item_id IS NULL THEN
      v_review_target := 'profile';
      v_target_url := format('/owners/%s', NEW.reviewee_id);
      v_title := format('%s left a %s★ review on your profile', v_reviewer_name, NEW.rating);
    ELSE
      v_review_target := 'item';
      v_target_url := format('/items/%s', NEW.item_id);
      v_title := format(
        '%s left a %s★ review on "%s"',
        v_reviewer_name,
        NEW.rating,
        COALESCE(NULLIF(trim(left(v_item_title, 45)), ''), 'your listing')
      );
    END IF;

    v_comment := left(trim(COALESCE(NEW.comment, '')), 120);
    v_body := CASE
      WHEN v_comment <> '' THEN format('"%s"', v_comment)
      WHEN v_review_target = 'profile' THEN 'New rating added to your LOOPA owner profile.'
      ELSE format('Rated your listing "%s".', COALESCE(NULLIF(trim(left(v_item_title, 60)), ''), 'item'))
    END;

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
        NEW.reviewee_id,
        v_title,
        v_body,
        v_body,
        'review',
        v_target_url,
        v_target_url,
        jsonb_build_object(
          'review_id', NEW.id,
          'review_target', v_review_target,
          'rating', NEW.rating,
          'reviewer_id', NEW.reviewer_id,
          'reviewer_name', v_reviewer_name,
          'reviewer_avatar_url', v_rev_avatar,
          'item_id', NEW.item_id,
          'item_title', v_item_title,
          'comment', v_comment
        )
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Backfill existing review notifications with reviewer name, target (profile vs item), and exact link
WITH matched_reviews AS (
  SELECT DISTINCT ON (n.id)
    n.id AS notif_id,
    r.id AS review_id,
    r.rating,
    r.reviewer_id,
    r.reviewee_id,
    r.item_id,
    COALESCE(r.review_type, 'booking') AS review_type,
    left(trim(COALESCE(r.comment, '')), 120) AS comment,
    COALESCE(
      NULLIF(trim(rp.full_name), ''),
      NULLIF(trim(rp.business_name), ''),
      NULLIF(split_part(trim(COALESCE(rp.email, '')), '@', 1), ''),
      'A LOOPA member'
    ) AS reviewer_name,
    COALESCE(rp.avatar_url, '') AS reviewer_avatar_url,
    COALESCE(i.title, '') AS item_title
  FROM public.notifications n
  JOIN public.reviews r
    ON r.reviewee_id = n.user_id
   AND (
     (n.link LIKE '/items/%' AND r.item_id::TEXT = replace(n.link, '/items/', ''))
     OR (n.link LIKE '/owners/%' AND r.item_id IS NULL)
   )
  LEFT JOIN public.profiles rp ON rp.id = r.reviewer_id
  LEFT JOIN public.items i ON i.id = r.item_id
  WHERE n.type = 'review'
  ORDER BY n.id, ABS(EXTRACT(EPOCH FROM (n.created_at - r.created_at))) ASC
)
UPDATE public.notifications n
SET
  title = CASE
    WHEN mr.review_type = 'profile' OR mr.item_id IS NULL
      THEN format('%s left a %s★ review on your profile', mr.reviewer_name, mr.rating)
    ELSE format(
      '%s left a %s★ review on "%s"',
      mr.reviewer_name,
      mr.rating,
      COALESCE(NULLIF(trim(left(mr.item_title, 45)), ''), 'your listing')
    )
  END,
  body = CASE
    WHEN mr.comment <> '' THEN format('"%s"', mr.comment)
    WHEN mr.review_type = 'profile' OR mr.item_id IS NULL THEN 'New rating added to your LOOPA owner profile.'
    ELSE format('Rated your listing "%s".', COALESCE(NULLIF(trim(left(mr.item_title, 60)), ''), 'item'))
  END,
  message = CASE
    WHEN mr.comment <> '' THEN format('"%s"', mr.comment)
    WHEN mr.review_type = 'profile' OR mr.item_id IS NULL THEN 'New rating added to your LOOPA owner profile.'
    ELSE format('Rated your listing "%s".', COALESCE(NULLIF(trim(left(mr.item_title, 60)), ''), 'item'))
  END,
  link = CASE
    WHEN mr.review_type = 'profile' OR mr.item_id IS NULL THEN format('/owners/%s', mr.reviewee_id)
    ELSE format('/items/%s', mr.item_id)
  END,
  action_url = CASE
    WHEN mr.review_type = 'profile' OR mr.item_id IS NULL THEN format('/owners/%s', mr.reviewee_id)
    ELSE format('/items/%s', mr.item_id)
  END,
  payload = jsonb_build_object(
    'review_id', mr.review_id,
    'review_target', CASE WHEN mr.review_type = 'profile' OR mr.item_id IS NULL THEN 'profile' ELSE 'item' END,
    'rating', mr.rating,
    'reviewer_id', mr.reviewer_id,
    'reviewer_name', mr.reviewer_name,
    'reviewer_avatar_url', mr.reviewer_avatar_url,
    'item_id', mr.item_id,
    'item_title', mr.item_title,
    'comment', mr.comment
  )
FROM matched_reviews mr
WHERE n.id = mr.notif_id;

NOTIFY pgrst, 'reload schema';

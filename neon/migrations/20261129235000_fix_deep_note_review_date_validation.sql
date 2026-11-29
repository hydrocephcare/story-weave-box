-- Use PostgreSQL's explicit digit class for the Gemini review date check.
CREATE OR REPLACE FUNCTION public.save_topic_deep(p_slug text, p_name text, p_category text, p_base jsonb, p_deep jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  existing public.topic_pages%rowtype;
  v_user uuid := auth.uid();
  v_admin boolean := false;
  v_subs boolean := false;
  v_paid boolean := false;
  v_entitled boolean := false;
BEGIN
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'auth');
  END IF;

  SELECT coalesce(public.has_role(v_user, 'admin'::public.app_role), false)
    INTO v_admin;
  SELECT coalesce((
    SELECT value = 'true'
    FROM public.app_settings
    WHERE key = 'subscriptions_enabled'
    LIMIT 1
  ), false) INTO v_subs;

  IF NOT v_admin AND v_subs THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.access_grants g
      WHERE (g.user_id = v_user OR lower(coalesce(g.email, '')) =
        lower(coalesce(auth.jwt()->>'email', '')))
        AND (g.expires_at IS NULL OR g.expires_at > now())
        AND coalesce(g.scope, 'all') IN ('all', 'premium', 'content')
    ) INTO v_paid;

    v_entitled := coalesce(public.has_premium_feature('deepNotes'), false)
      OR v_paid
      OR EXISTS (
        SELECT 1
        FROM public.feature_usage
        WHERE user_id = v_user
          AND feature = 'ai_note_generation'
          AND period_start = date_trunc('week', current_date)::date
          AND used > 0
      );

    IF NOT v_entitled THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'quota');
    END IF;
  END IF;

  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR length(p_slug) > 80 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'slug');
  END IF;
  IF p_deep IS NULL OR jsonb_typeof(p_deep) <> 'object' OR pg_column_size(p_deep) > 90000 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'size');
  END IF;
  IF jsonb_typeof(p_deep->'sections') <> 'array'
     OR jsonb_typeof(p_deep->'exam') <> 'array'
     OR jsonb_array_length(p_deep->'sections') < 4
     OR jsonb_array_length(p_deep->'sections') > 14
     OR jsonb_array_length(p_deep->'exam') < 6
     OR jsonb_array_length(p_deep->'exam') > 14 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'shape');
  END IF;
  IF coalesce(p_deep->>'checked', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}
     OR (p_deep->>'checked')::date <> current_date THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'review');
  END IF;
  IF p_deep::text ~* '(https?:|www\\.|<[a-z/!]|javascript:|onerror\\s*=|data:text)' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unsafe');
  END IF;

  SELECT * INTO existing
  FROM public.topic_pages
  WHERE slug = p_slug AND status = 'published'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing');
  END IF;

  IF existing.content ? 'deep' AND (existing.content->'deep') ? 'vivas' THEN
    RETURN jsonb_build_object('ok', true, 'existing', true);
  END IF;

  UPDATE public.topic_pages
  SET content = (existing.content - 'deep') || jsonb_build_object('deep', p_deep),
      updated_at = now()
  WHERE slug = p_slug AND status = 'published';

  RETURN jsonb_build_object('ok', true, 'saved', true);
END;
$function$

     OR (p_deep->>'checked')::date <> current_date THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'review');
  END IF;
  IF p_deep::text ~* '(https?:|www\\.|<[a-z/!]|javascript:|onerror\\s*=|data:text)' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unsafe');
  END IF;

  SELECT * INTO existing
  FROM public.topic_pages
  WHERE slug = p_slug AND status = 'published'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing');
  END IF;

  IF existing.content ? 'deep' AND (existing.content->'deep') ? 'vivas' THEN
    RETURN jsonb_build_object('ok', true, 'existing', true);
  END IF;

  UPDATE public.topic_pages
  SET content = (existing.content - 'deep') || jsonb_build_object('deep', p_deep),
      updated_at = now()
  WHERE slug = p_slug AND status = 'published';

  RETURN jsonb_build_object('ok', true, 'saved', true);
END;
$function$


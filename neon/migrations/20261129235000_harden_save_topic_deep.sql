-- Enforce service-role-only deep-note persistence and require independently reviewed evidence.
CREATE OR REPLACE FUNCTION public.save_topic_deep(p_slug text, p_name text, p_category text, p_base jsonb, p_deep jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  existing public.topic_pages%rowtype;
  affected_rows integer;
BEGIN
  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR length(p_slug) > 80 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'slug');
  END IF;
  IF p_deep IS NULL OR jsonb_typeof(p_deep) <> 'object' OR pg_column_size(p_deep) > 90000 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'size');
  END IF;
  IF coalesce(p_deep->>'checked', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}
    RETURN jsonb_build_object('ok', false, 'reason', 'shape');
  END IF;
  IF p_deep::text ~* '(https?:|www[.]|<[a-z/!]|javascript:|onerror[[:space:]]*=|data:text)' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unsafe');
  END IF;

  -- Deep notes enrich an existing published topic only. This RPC must never
  -- create a new public topic or accept caller-supplied base content as a page.
  SELECT * INTO existing
  FROM public.topic_pages
  WHERE slug = p_slug AND status = 'published'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing');
  END IF;

  IF existing.content IS NULL OR jsonb_typeof(existing.content) <> 'object'
     OR jsonb_typeof(existing.content->'sections') IS DISTINCT FROM 'array'
     OR (CASE WHEN jsonb_typeof(existing.content->'sections') = 'array'
              THEN jsonb_array_length(existing.content->'sections') ELSE 0 END) < 3
     OR length(coalesce(existing.content->>'summary', '')) < 40 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'base');
  END IF;

  IF existing.content ? 'deep'
     AND existing.content->'deep'->>'reviewStatus' = 'passed'
     AND length(coalesce(existing.content->'deep'->>'reviewModel', '')) > 0
     AND length(coalesce(existing.content->'deep'->>'reviewedAt', '')) >= 8
     AND (existing.content->'deep') ? 'vivas' THEN
    RETURN jsonb_build_object('ok', true, 'existing', true);
  END IF;

  UPDATE public.topic_pages
  SET content = (coalesce(existing.content, '{}'::jsonb) - 'deep') || jsonb_build_object('deep', p_deep),
      updated_at = now()
  WHERE slug = p_slug AND status = 'published';
  GET DIAGNOSTICS affected_rows = ROW_COUNT;

  IF affected_rows = 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'slug_conflict');
  END IF;
  RETURN jsonb_build_object('ok', true, 'saved', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.save_topic_deep(text, text, text, jsonb, jsonb) FROM PUBLIC, anonymous, authenticated;
GRANT EXECUTE ON FUNCTION public.save_topic_deep(text, text, text, jsonb, jsonb) TO service_role;

     OR coalesce(p_deep->>'reviewedAt', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}
    RETURN jsonb_build_object('ok', false, 'reason', 'shape');
  END IF;
  IF p_deep::text ~* '(https?:|www[.]|<[a-z/!]|javascript:|onerror[[:space:]]*=|data:text)' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unsafe');
  END IF;

  -- Deep notes enrich an existing published topic only. This RPC must never
  -- create a new public topic or accept caller-supplied base content as a page.
  SELECT * INTO existing
  FROM public.topic_pages
  WHERE slug = p_slug AND status = 'published'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing');
  END IF;

  IF existing.content IS NULL OR jsonb_typeof(existing.content) <> 'object'
     OR jsonb_typeof(existing.content->'sections') IS DISTINCT FROM 'array'
     OR (CASE WHEN jsonb_typeof(existing.content->'sections') = 'array'
              THEN jsonb_array_length(existing.content->'sections') ELSE 0 END) < 3
     OR length(coalesce(existing.content->>'summary', '')) < 40 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'base');
  END IF;

  IF existing.content ? 'deep'
     AND existing.content->'deep'->>'reviewStatus' = 'passed'
     AND length(coalesce(existing.content->'deep'->>'reviewModel', '')) > 0
     AND length(coalesce(existing.content->'deep'->>'reviewedAt', '')) >= 8
     AND (existing.content->'deep') ? 'vivas' THEN
    RETURN jsonb_build_object('ok', true, 'existing', true);
  END IF;

  UPDATE public.topic_pages
  SET content = (coalesce(existing.content, '{}'::jsonb) - 'deep') || jsonb_build_object('deep', p_deep),
      updated_at = now()
  WHERE slug = p_slug AND status = 'published';
  GET DIAGNOSTICS affected_rows = ROW_COUNT;

  IF affected_rows = 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'slug_conflict');
  END IF;
  RETURN jsonb_build_object('ok', true, 'saved', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.save_topic_deep(text, text, text, jsonb, jsonb) FROM PUBLIC, anonymous, authenticated;
GRANT EXECUTE ON FUNCTION public.save_topic_deep(text, text, text, jsonb, jsonb) TO service_role;

     OR p_deep->>'reviewStatus' IS DISTINCT FROM 'passed'
     OR length(coalesce(p_deep->>'reviewModel', '')) = 0
     OR jsonb_typeof(p_deep->'sections') IS DISTINCT FROM 'array'
     OR (CASE WHEN jsonb_typeof(p_deep->'sections') = 'array'
              THEN jsonb_array_length(p_deep->'sections') ELSE 0 END) NOT BETWEEN 7 AND 14
     OR (CASE WHEN jsonb_typeof(p_deep->'vivas') = 'array'
              THEN jsonb_array_length(p_deep->'vivas') ELSE 0 END) NOT BETWEEN 12 AND 20
     OR (CASE WHEN jsonb_typeof(p_deep->'exam') = 'array'
              THEN jsonb_array_length(p_deep->'exam') ELSE 0 END) NOT BETWEEN 12 AND 14
     OR (CASE WHEN jsonb_typeof(p_deep->'mcqs') = 'array'
              THEN jsonb_array_length(p_deep->'mcqs') ELSE 0 END) NOT BETWEEN 6 AND 10
     OR (CASE WHEN jsonb_typeof(p_deep->'cases') = 'array'
              THEN jsonb_array_length(p_deep->'cases') ELSE 0 END) NOT BETWEEN 2 AND 3
     OR (CASE WHEN jsonb_typeof(p_deep->'facts') = 'array'
              THEN jsonb_array_length(p_deep->'facts') ELSE 0 END) NOT BETWEEN 6 AND 12
     OR (CASE WHEN jsonb_typeof(p_deep->'mistakes') = 'array'
              THEN jsonb_array_length(p_deep->'mistakes') ELSE 0 END) NOT BETWEEN 5 AND 10 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'shape');
  END IF;
  IF p_deep::text ~* '(https?:|www[.]|<[a-z/!]|javascript:|onerror[[:space:]]*=|data:text)' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unsafe');
  END IF;

  -- Deep notes enrich an existing published topic only. This RPC must never
  -- create a new public topic or accept caller-supplied base content as a page.
  SELECT * INTO existing
  FROM public.topic_pages
  WHERE slug = p_slug AND status = 'published'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing');
  END IF;

  IF existing.content IS NULL OR jsonb_typeof(existing.content) <> 'object'
     OR jsonb_typeof(existing.content->'sections') IS DISTINCT FROM 'array'
     OR (CASE WHEN jsonb_typeof(existing.content->'sections') = 'array'
              THEN jsonb_array_length(existing.content->'sections') ELSE 0 END) < 3
     OR length(coalesce(existing.content->>'summary', '')) < 40 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'base');
  END IF;

  IF existing.content ? 'deep'
     AND existing.content->'deep'->>'reviewStatus' = 'passed'
     AND length(coalesce(existing.content->'deep'->>'reviewModel', '')) > 0
     AND length(coalesce(existing.content->'deep'->>'reviewedAt', '')) >= 8
     AND (existing.content->'deep') ? 'vivas' THEN
    RETURN jsonb_build_object('ok', true, 'existing', true);
  END IF;

  UPDATE public.topic_pages
  SET content = (coalesce(existing.content, '{}'::jsonb) - 'deep') || jsonb_build_object('deep', p_deep),
      updated_at = now()
  WHERE slug = p_slug AND status = 'published';
  GET DIAGNOSTICS affected_rows = ROW_COUNT;

  IF affected_rows = 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'slug_conflict');
  END IF;
  RETURN jsonb_build_object('ok', true, 'saved', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.save_topic_deep(text, text, text, jsonb, jsonb) FROM PUBLIC, anonymous, authenticated;
GRANT EXECUTE ON FUNCTION public.save_topic_deep(text, text, text, jsonb, jsonb) TO service_role;

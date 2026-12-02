-- Repair visitor analytics semantics on the Neon production database.
-- Historical directory name is retained for repository compatibility; the live database is Neon.

CREATE OR REPLACE FUNCTION public.admin_site_stats(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  d int := least(greatest(coalesce(p_days, 30), 1), 400);
  today_local date := (now() at time zone 'Africa/Nairobi')::date;
  since_day date := today_local - (least(greatest(coalesce(p_days, 30), 1), 400) - 1);
  visitor_total bigint := 0;
  returning_total bigint := 0;
  session_total bigint := 0;
  repeat_session_visitors bigint := 0;
  result jsonb;
BEGIN
  IF NOT public.has_role((select auth.uid()), 'admin') THEN
    RAISE EXCEPTION 'admin only';
  END IF;

  SELECT count(DISTINCT person) INTO visitor_total
  FROM public.site_visits_eff
  WHERE day >= since_day AND NOT is_admin;

  -- Returning means seen before the selected period, not merely on an earlier
  -- day inside the same period.
  SELECT count(DISTINCT c.person) INTO returning_total
  FROM public.site_visits_eff c
  WHERE c.day >= since_day
    AND NOT c.is_admin
    AND EXISTS (
      SELECT 1
      FROM public.site_visits_eff p
      WHERE p.person = c.person
        AND p.day < since_day
        AND NOT p.is_admin
    );

  WITH sequenced AS (
    SELECT v.person, v.at,
      lag(v.at) OVER (PARTITION BY v.person ORDER BY v.at) AS prev
    FROM public.site_visits_eff v
    WHERE v.at >= (since_day::timestamp AT TIME ZONE 'Africa/Nairobi') - interval '30 minutes'
      AND NOT v.is_admin
  ),
  starts AS (
    SELECT person, at,
      CASE WHEN prev IS NULL OR at - prev > interval '30 minutes' THEN 1 ELSE 0 END AS flag
    FROM sequenced
    WHERE at >= (since_day::timestamp AT TIME ZONE 'Africa/Nairobi')
  ),
  per_person AS (
    SELECT person, sum(flag)::bigint AS sessions
    FROM starts
    GROUP BY person
  )
  SELECT coalesce(sum(sessions), 0),
         count(*) FILTER (WHERE sessions > 1)
  INTO session_total, repeat_session_visitors
  FROM per_person;

  SELECT jsonb_build_object(
    'days', d,
    'since', since_day,
    'online', jsonb_build_object(
      'total', (
        SELECT count(*) FROM public.site_presence
        WHERE last_seen > now() - interval '2 minutes' AND NOT is_admin
      ),
      'members', (
        SELECT count(*) FROM public.site_presence
        WHERE last_seen > now() - interval '2 minutes' AND member AND NOT is_admin
      ),
      'paths', '[]'::jsonb,
      'windowSeconds', 120
    ),
    'totals', (
      SELECT jsonb_build_object(
        'visitors', count(DISTINCT person),
        'members', count(DISTINCT person) FILTER (WHERE person LIKE 'u-%'),
        'views', count(*)
      )
      FROM public.site_visits_eff
      WHERE day >= since_day AND NOT is_admin
    ),
    'today', (
      SELECT jsonb_build_object(
        'visitors', count(DISTINCT person),
        'members', count(DISTINCT person) FILTER (WHERE person LIKE 'u-%'),
        'views', count(*)
      )
      FROM public.site_visits_eff
      WHERE day = today_local AND NOT is_admin
    ),
    'daily', (
      SELECT coalesce(
        jsonb_agg(jsonb_build_object('day', day, 'visitors', visitors, 'members', members, 'views', views) ORDER BY day),
        '[]'::jsonb
      )
      FROM (
        SELECT day,
          count(DISTINCT person) AS visitors,
          count(DISTINCT person) FILTER (WHERE person LIKE 'u-%') AS members,
          count(*) AS views
        FROM public.site_visits_eff
        WHERE day >= since_day AND NOT is_admin
        GROUP BY day
      ) x
    ),
    'top', '[]'::jsonb,
    'devices', (
      SELECT coalesce(
        jsonb_agg(jsonb_build_object('device', device, 'visitors', views)),
        '[]'::jsonb
      )
      FROM (
        SELECT device, sum(views)::bigint AS views
        FROM public.site_device_daily
        WHERE day >= since_day
        GROUP BY device
        ORDER BY views DESC
      ) x
    ),
    'returning', returning_total,
    'newVisitors', greatest(visitor_total - returning_total, 0),
    'returningRate', CASE WHEN visitor_total > 0
      THEN round(returning_total::numeric * 100 / visitor_total, 1) ELSE 0 END,
    'sessions', session_total,
    'repeatSessionVisitors', repeat_session_visitors,
    'repeatSessionRate', CASE WHEN visitor_total > 0
      THEN round(repeat_session_visitors::numeric * 100 / visitor_total, 1) ELSE 0 END,
    'avgPagesPerVisitor', CASE WHEN visitor_total > 0
      THEN round((
        SELECT count(*)::numeric FROM public.site_visits_eff
        WHERE day >= since_day AND NOT is_admin
      ) / visitor_total, 2) ELSE 0 END,
    'accounts', jsonb_build_object(
      'total', (SELECT count(*) FROM neon_auth."user"),
      'new', (
        SELECT count(*) FROM neon_auth."user"
        WHERE "createdAt" >= (since_day::timestamp AT TIME ZONE 'Africa/Nairobi')
      ),
      'active', (
        SELECT count(DISTINCT person) FROM public.site_visits_eff
        WHERE day >= since_day AND NOT is_admin AND person LIKE 'u-%'
      )
    ),
    'identityNote', 'Guest counts are browser identities, not verified people; automated traffic may be included.',
    'onlineWindowSeconds', 120
  ) INTO result;

  RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_site_engagement(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  d int := least(greatest(coalesce(p_days, 30), 1), 400);
  since_day date := (now() at time zone 'Africa/Nairobi')::date - (least(greatest(coalesce(p_days, 30), 1), 400) - 1);
  event_totals jsonb;
  result jsonb;
BEGIN
  IF NOT public.has_role((select auth.uid()), 'admin') THEN
    RAISE EXCEPTION 'admin only';
  END IF;

  SELECT coalesce(jsonb_object_agg(event_name, total_events), '{}'::jsonb)
  INTO event_totals
  FROM (
    SELECT event_name, sum(events)::bigint AS total_events
    FROM public.site_analytics_daily
    WHERE day >= since_day
    GROUP BY event_name
  ) totals;

  SELECT jsonb_build_object(
    'days', d,
    'since', since_day,
    'generatedAt', now(),
    'source', 'Neon public.site_analytics_daily',
    'counts', jsonb_build_object(
      'searches', coalesce((event_totals->>'search')::bigint, 0),
      'courseOpens', coalesce((event_totals->>'course_open')::bigint, 0),
      'resourceOpens', coalesce((event_totals->>'resource_open')::bigint, 0),
      'mcqAnswers', coalesce((event_totals->>'mcq_answer')::bigint, 0),
      'flashcardReviews', coalesce((event_totals->>'flashcard_review')::bigint, 0),
      'examStarts', coalesce((event_totals->>'exam_start')::bigint, 0),
      'examCompletes', coalesce((event_totals->>'exam_complete')::bigint, 0)
    )
  ) INTO result;

  RETURN result;
END;
$function$;

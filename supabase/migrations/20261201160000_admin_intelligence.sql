-- OmpathStudy admin intelligence.
-- Daily aggregates for page popularity, internal search demand, navigation and acquisition.
-- Per-account data is limited to daily learning totals; no per-user page or search history is stored.

CREATE TABLE IF NOT EXISTS public.site_page_daily (
  day date NOT NULL,
  path text NOT NULL CHECK (length(path) BETWEEN 1 AND 200),
  views bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path)
);
CREATE TABLE IF NOT EXISTS public.site_search_daily (
  day date NOT NULL,
  query text NOT NULL CHECK (length(query) BETWEEN 1 AND 100),
  searches bigint NOT NULL DEFAULT 0,
  zero_results bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, query)
);
CREATE TABLE IF NOT EXISTS public.site_navigation_daily (
  day date NOT NULL,
  label text NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
  target text NOT NULL CHECK (length(target) BETWEEN 1 AND 160),
  clicks bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, label, target)
);
CREATE TABLE IF NOT EXISTS public.site_acquisition_daily (
  day date NOT NULL,
  source text NOT NULL CHECK (length(source) BETWEEN 1 AND 30),
  visits bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, source)
);
CREATE TABLE IF NOT EXISTS public.site_user_activity_daily (
  day date NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  events bigint NOT NULL DEFAULT 0,
  resource_opens bigint NOT NULL DEFAULT 0,
  mcq_answers bigint NOT NULL DEFAULT 0,
  flashcard_reviews bigint NOT NULL DEFAULT 0,
  exam_starts bigint NOT NULL DEFAULT 0,
  exam_completes bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, user_id)
);

ALTER TABLE public.site_page_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_search_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_navigation_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_acquisition_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_user_activity_daily ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.track_site_page_view(p_path text, p_device text DEFAULT NULL, p_source text DEFAULT 'direct')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  d date := (now() AT TIME ZONE 'Africa/Nairobi')::date;
  s text := CASE WHEN p_source IN ('google','bing','social','referral','direct') THEN p_source ELSE 'referral' END;
BEGIN
  IF coalesce(public.has_role(auth.uid(),'admin'),false) THEN RETURN; END IF;
  IF p_path IS NULL OR p_path !~ '^/' OR length(p_path)>200 OR p_path LIKE '/admin%' THEN RETURN; END IF;
  INSERT INTO public.site_page_daily(day,path,views) VALUES(d,p_path,1)
  ON CONFLICT(day,path) DO UPDATE SET views=public.site_page_daily.views+1;
  INSERT INTO public.site_acquisition_daily(day,source,visits) VALUES(d,s,1)
  ON CONFLICT(day,source) DO UPDATE SET visits=public.site_acquisition_daily.visits+1;
END;
$$;

CREATE OR REPLACE FUNCTION public.track_site_search(p_query text, p_results_count integer DEFAULT 0)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  q text;
  d date := (now() AT TIME ZONE 'Africa/Nairobi')::date;
BEGIN
  IF coalesce(public.has_role(auth.uid(),'admin'),false) THEN RETURN; END IF;
  IF p_query IS NULL OR length(trim(p_query))<2 THEN RETURN; END IF;
  q := lower(trim(p_query));
  q := regexp_replace(q, '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}', '[email]', 'gi');
  q := regexp_replace(q, '(\+?\d[\d ()-]{7,}\d)', '[number]', 'g');
  q := regexp_replace(q, '\s+', ' ', 'g');
  q := left(q,100);
  INSERT INTO public.site_search_daily(day,query,searches,zero_results)
  VALUES(d,q,1,CASE WHEN coalesce(p_results_count,0)<=0 THEN 1 ELSE 0 END)
  ON CONFLICT(day,query) DO UPDATE SET
    searches=public.site_search_daily.searches+1,
    zero_results=public.site_search_daily.zero_results+EXCLUDED.zero_results;
END;
$$;

CREATE OR REPLACE FUNCTION public.track_site_navigation(p_label text, p_target text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d date := (now() AT TIME ZONE 'Africa/Nairobi')::date;
BEGIN
  IF coalesce(public.has_role(auth.uid(),'admin'),false) THEN RETURN; END IF;
  IF p_label IS NULL OR p_target IS NULL OR length(trim(p_label))<1 OR length(p_label)>60 OR length(p_target)>160 OR p_target LIKE '/admin%' THEN RETURN; END IF;
  INSERT INTO public.site_navigation_daily(day,label,target,clicks)
  VALUES(d,left(trim(p_label),60),left(p_target,160),1)
  ON CONFLICT(day,label,target) DO UPDATE SET clicks=public.site_navigation_daily.clicks+1;
END;
$$;

CREATE OR REPLACE FUNCTION public.track_site_event(p_visitor text, p_event_name text, p_path text, p_properties jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  d date := (now() AT TIME ZONE 'Africa/Nairobi')::date;
  uid uuid := auth.uid();
BEGIN
  IF coalesce(public.has_role(uid,'admin'),false) THEN RETURN; END IF;
  IF p_event_name NOT IN ('search','course_open','resource_open','mcq_answer','flashcard_review','exam_start','exam_complete') THEN RETURN; END IF;
  INSERT INTO public.site_analytics_daily(day,event_name,events) VALUES(d,p_event_name,1)
  ON CONFLICT(day,event_name) DO UPDATE SET events=public.site_analytics_daily.events+1;
  IF uid IS NOT NULL THEN
    INSERT INTO public.site_user_activity_daily(day,user_id,events,resource_opens,mcq_answers,flashcard_reviews,exam_starts,exam_completes)
    VALUES(d,uid,1,
      CASE WHEN p_event_name='resource_open' THEN 1 ELSE 0 END,
      CASE WHEN p_event_name='mcq_answer' THEN 1 ELSE 0 END,
      CASE WHEN p_event_name='flashcard_review' THEN 1 ELSE 0 END,
      CASE WHEN p_event_name='exam_start' THEN 1 ELSE 0 END,
      CASE WHEN p_event_name='exam_complete' THEN 1 ELSE 0 END)
    ON CONFLICT(day,user_id) DO UPDATE SET
      events=public.site_user_activity_daily.events+1,
      resource_opens=public.site_user_activity_daily.resource_opens+EXCLUDED.resource_opens,
      mcq_answers=public.site_user_activity_daily.mcq_answers+EXCLUDED.mcq_answers,
      flashcard_reviews=public.site_user_activity_daily.flashcard_reviews+EXCLUDED.flashcard_reviews,
      exam_starts=public.site_user_activity_daily.exam_starts+EXCLUDED.exam_starts,
      exam_completes=public.site_user_activity_daily.exam_completes+EXCLUDED.exam_completes;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_site_intelligence(p_days integer DEFAULT 30)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  since_day date := (now() AT TIME ZONE 'Africa/Nairobi')::date-(least(greatest(coalesce(p_days,30),1),400)-1);
  result jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'admin only'; END IF;
  SELECT jsonb_build_object(
    'since',since_day,
    'totals',jsonb_build_object(
      'pageViews',(SELECT coalesce(sum(views),0) FROM public.site_page_daily WHERE day>=since_day),
      'searches',(SELECT coalesce(sum(searches),0) FROM public.site_search_daily WHERE day>=since_day),
      'activeStudents',(SELECT count(DISTINCT user_id) FROM public.site_user_activity_daily WHERE day>=since_day),
      'navClicks',(SELECT coalesce(sum(clicks),0) FROM public.site_navigation_daily WHERE day>=since_day)
    ),
    'topPages',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (
      SELECT path,sum(views)::bigint views FROM public.site_page_daily WHERE day>=since_day GROUP BY path ORDER BY views DESC LIMIT 100
    ) x),
    'topSearches',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (
      SELECT query,sum(searches)::bigint searches,sum(zero_results)::bigint zero_results
      FROM public.site_search_daily WHERE day>=since_day GROUP BY query ORDER BY searches DESC LIMIT 100
    ) x),
    'academicYears',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.study_year),'[]'::jsonb) FROM (
      SELECT p.study_year,count(DISTINCT p.user_id)::bigint accounts,count(DISTINCT a.user_id)::bigint active_users,
        coalesce(sum(a.events),0)::bigint events,coalesce(sum(a.resource_opens),0)::bigint resource_opens,
        coalesce(sum(a.mcq_answers),0)::bigint mcq_answers
      FROM public.profiles p LEFT JOIN public.site_user_activity_daily a ON a.user_id=p.user_id AND a.day>=since_day
      WHERE p.study_year BETWEEN 1 AND 6 GROUP BY p.study_year
    ) x),
    'studentActivity',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.events DESC),'[]'::jsonb) FROM (
      SELECT p.user_id,split_part(coalesce(nullif(trim(p.display_name),''),'Student'),' ',1) first_name,
        p.study_year,count(DISTINCT a.day)::bigint active_days,sum(a.events)::bigint events,
        sum(a.resource_opens)::bigint resource_opens,sum(a.mcq_answers)::bigint mcq_answers,
        sum(a.flashcard_reviews)::bigint flashcard_reviews,sum(a.exam_starts)::bigint exam_starts,
        sum(a.exam_completes)::bigint exam_completes
      FROM public.site_user_activity_daily a JOIN public.profiles p ON p.user_id=a.user_id
      WHERE a.day>=since_day GROUP BY p.user_id,p.display_name,p.study_year ORDER BY sum(a.events) DESC LIMIT 50
    ) x),
    'navigation',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (
      SELECT label,target,sum(clicks)::bigint clicks FROM public.site_navigation_daily
      WHERE day>=since_day GROUP BY label,target ORDER BY clicks DESC LIMIT 50
    ) x),
    'acquisition',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (
      SELECT source,sum(visits)::bigint visits FROM public.site_acquisition_daily
      WHERE day>=since_day GROUP BY source ORDER BY visits DESC
    ) x),
    'engagement',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (
      SELECT event_name,sum(events)::bigint events FROM public.site_analytics_daily
      WHERE day>=since_day GROUP BY event_name ORDER BY events DESC
    ) x)
  ) INTO result;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.track_site_page_view(text,text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.track_site_search(text,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.track_site_navigation(text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.track_site_event(text,text,text,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_site_intelligence(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_site_page_view(text,text,text) TO anonymous,authenticated;
GRANT EXECUTE ON FUNCTION public.track_site_search(text,integer) TO anonymous,authenticated;
GRANT EXECUTE ON FUNCTION public.track_site_navigation(text,text) TO anonymous,authenticated;
GRANT EXECUTE ON FUNCTION public.track_site_event(text,text,text,jsonb) TO anonymous,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_site_intelligence(integer) TO authenticated;

-- Search prediction and spelling correction are lightweight search helpers,
-- not premium content generation. Keep them free by default while allowing the
-- existing site_config proFeatures setting to restrict them later if desired.
CREATE OR REPLACE FUNCTION public.has_premium_feature(p_feature text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt()->>'email', ''));
  v_subscriptions boolean := false;
  v_tier text := null;
  v_default_tier text;
  v_config jsonb := '{}'::jsonb;
BEGIN
  v_default_tier := CASE p_feature
    WHEN 'deepNotes' THEN 'pro'
    WHEN 'unlimitedAi' THEN 'pro'
    WHEN 'unlimitedPictures' THEN 'pro'
    WHEN 'longQuiz' THEN 'pro'
    WHEN 'aiFlashcards' THEN 'pro'
    WHEN 'aiMcqs' THEN 'pro'
    WHEN 'aiEssayPractice' THEN 'pro'
    WHEN 'searchPrediction' THEN 'free'
    WHEN 'essays' THEN 'free'
    WHEN 'fullPaper' THEN 'free'
    WHEN 'studyPlanSave' THEN 'pro'
    WHEN 'reminders' THEN 'pro'
    WHEN 'review' THEN 'pro'
    ELSE null
  END;
  IF v_default_tier IS NULL THEN RETURN false; END IF;

  SELECT coalesce((SELECT value = 'true' FROM public.app_settings WHERE key = 'subscriptions_enabled' LIMIT 1), false)
    INTO v_subscriptions;
  IF NOT v_subscriptions THEN RETURN true; END IF;

  BEGIN
    SELECT value::jsonb INTO v_config FROM public.app_settings WHERE key = 'site_config' LIMIT 1;
    v_tier := v_config #>> array['proFeatures', p_feature];
  EXCEPTION WHEN OTHERS THEN
    v_tier := null;
  END;
  IF coalesce(v_tier, '') NOT IN ('free', 'pro') THEN v_tier := v_default_tier; END IF;
  IF v_tier = 'free' THEN RETURN true; END IF;
  IF v_user IS NOT NULL AND public.has_role(v_user, 'admin'::public.app_role) THEN RETURN true; END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.access_grants g
    WHERE (g.user_id = v_user OR (v_email <> '' AND lower(coalesce(g.email, '')) = v_email))
      AND (g.expires_at IS NULL OR g.expires_at > now())
      AND coalesce(g.scope, 'all') IN ('all', 'premium', 'content')
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.consume_feature(p_feature text, p_units integer DEFAULT 1)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_admin boolean := false;
  v_subs boolean := false;
  v_paid boolean := false;
  v_feature_key text := null;
  v_limit integer := 0;
  v_period date := current_date;
  v_period_type text := 'day';
  v_key text;
  v_used integer := 0;
BEGIN
  IF v_user IS NULL THEN RETURN jsonb_build_object('allowed', false, 'reason', 'login_required', 'remaining', 0); END IF;
  IF p_units IS NULL OR p_units < 1 OR p_units > 100 THEN RETURN jsonb_build_object('allowed', false, 'reason', 'invalid_units', 'remaining', 0); END IF;
  SELECT public.has_role(v_user, 'admin'::public.app_role) INTO v_admin;
  IF coalesce(v_admin, false) THEN RETURN jsonb_build_object('allowed', true, 'reason', 'admin', 'unlimited', true); END IF;
  SELECT coalesce((SELECT value = 'true' FROM public.app_settings WHERE key = 'subscriptions_enabled' LIMIT 1), false) INTO v_subs;
  IF NOT v_subs THEN RETURN jsonb_build_object('allowed', true, 'reason', 'subscriptions_disabled', 'unlimited', true); END IF;
  SELECT EXISTS (
    SELECT 1 FROM public.access_grants g
    WHERE (g.user_id = v_user OR lower(coalesce(g.email, '')) = lower(coalesce(auth.jwt()->>'email', '')))
      AND (g.expires_at IS NULL OR g.expires_at > now())
      AND coalesce(g.scope, 'all') IN ('all', 'premium', 'content')
  ) INTO v_paid;
  IF v_paid THEN RETURN jsonb_build_object('allowed', true, 'reason', 'active_plan', 'unlimited', true); END IF;

  v_feature_key := CASE p_feature
    WHEN 'ompath_ai_questions' THEN 'unlimitedAi'
    WHEN 'ai_picture_questions' THEN 'unlimitedPictures'
    WHEN 'ai_note_generation' THEN 'deepNotes'
    WHEN 'ai_flashcard_generation' THEN 'aiFlashcards'
    WHEN 'ai_mcq_generation' THEN 'aiMcqs'
    WHEN 'ai_essay_generation' THEN 'aiEssayPractice'
    WHEN 'search_prediction' THEN 'searchPrediction'
    ELSE null
  END;
  IF v_feature_key IS NOT NULL AND public.has_premium_feature(v_feature_key) THEN
    RETURN jsonb_build_object('allowed', true, 'reason', 'feature_free', 'unlimited', true);
  END IF;

  CASE p_feature
    WHEN 'ompath_ai_questions' THEN v_key := 'free_ompath_ai_daily'; v_period_type := 'day';
    WHEN 'ai_note_generation' THEN v_key := 'free_ai_note_generation_weekly'; v_period_type := 'week';
    WHEN 'ai_flashcard_generation' THEN v_key := 'free_ai_flashcard_generation_weekly'; v_period_type := 'week';
    WHEN 'ai_mcq_generation' THEN v_key := 'free_ai_mcq_generation_weekly'; v_period_type := 'week';
    WHEN 'ai_essay_generation' THEN v_key := 'free_ai_essay_generation_weekly'; v_period_type := 'week';
    WHEN 'ai_picture_questions' THEN v_key := 'free_ai_picture_questions_daily'; v_period_type := 'day';
    WHEN 'topic_page_generation' THEN v_key := 'free_topic_page_generation_weekly'; v_period_type := 'week';
    WHEN 'search_prediction' THEN v_key := 'free_search_prediction_daily'; v_period_type := 'day';
    ELSE RETURN jsonb_build_object('allowed', false, 'reason', 'unknown_feature', 'remaining', 0);
  END CASE;

  SELECT greatest(0, coalesce(nullif(value, '')::integer, 0)) INTO v_limit FROM public.app_settings WHERE key = v_key;
  IF NOT FOUND THEN
    v_limit := CASE v_key
      WHEN 'free_ompath_ai_daily' THEN 8
      WHEN 'free_ai_note_generation_weekly' THEN 2
      WHEN 'free_ai_flashcard_generation_weekly' THEN 2
      WHEN 'free_ai_mcq_generation_weekly' THEN 2
      WHEN 'free_ai_essay_generation_weekly' THEN 2
      WHEN 'free_ai_picture_questions_daily' THEN 15
      WHEN 'free_topic_page_generation_weekly' THEN 1
      ELSE 0
    END;
  END IF;
  IF v_limit = 0 THEN RETURN jsonb_build_object('allowed', false, 'reason', 'upgrade_required', 'remaining', 0, 'limit', v_limit); END IF;
  IF v_period_type = 'week' THEN v_period := date_trunc('week', current_date)::date; END IF;

  INSERT INTO public.feature_usage(user_id, feature, period_start, used, updated_at)
  VALUES (v_user, p_feature, v_period, p_units, now())
  ON CONFLICT (user_id, feature, period_start)
  DO UPDATE SET used = public.feature_usage.used + excluded.used, updated_at = now()
  WHERE public.feature_usage.used + excluded.used <= v_limit
  RETURNING used INTO v_used;
  IF v_used IS NULL THEN
    SELECT used INTO v_used FROM public.feature_usage WHERE user_id = v_user AND feature = p_feature AND period_start = v_period;
    RETURN jsonb_build_object('allowed', false, 'reason', 'quota_exhausted', 'used', coalesce(v_used, 0), 'limit', v_limit, 'remaining', 0, 'period', v_period_type);
  END IF;
  RETURN jsonb_build_object('allowed', true, 'reason', 'free_allowance', 'used', v_used, 'limit', v_limit, 'remaining', greatest(0, v_limit - v_used), 'period', v_period_type);
END;
$function$;

-- Protect the premium Deep Exam Notes at the data boundary.
-- Public topic pages remain readable; only the nested premium payload is withheld.
-- Existing content and grants are preserved.

create or replace function public.has_premium_feature(p_feature text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt()->>'email', ''));
  v_subscriptions boolean := false;
  v_tier text := null;
  v_default_tier text;
  v_config jsonb := '{}'::jsonb;
begin
  -- Keep this allow-list aligned with src/lib/features.ts. Unknown keys fail closed.
  v_default_tier := case p_feature
    when 'deepNotes' then 'pro'
    when 'unlimitedAi' then 'pro'
    when 'unlimitedPictures' then 'pro'
    when 'longQuiz' then 'pro'
    when 'aiFlashcards' then 'pro'
    when 'aiMcqs' then 'pro'
    when 'aiEssayPractice' then 'pro'
    when 'essays' then 'free'
    when 'fullPaper' then 'free'
    when 'studyPlanSave' then 'pro'
    when 'reminders' then 'pro'
    when 'review' then 'pro'
    else null
  end;
  if v_default_tier is null then
    return false;
  end if;

  select coalesce((
    select value = 'true'
    from public.app_settings
    where key = 'subscriptions_enabled'
    limit 1
  ), false) into v_subscriptions;

  -- The site-wide off switch intentionally makes all features free.
  if not v_subscriptions then
    return true;
  end if;

  begin
    select value::jsonb into v_config
    from public.app_settings
    where key = 'site_config'
    limit 1;
    v_tier := v_config #>> array['proFeatures', p_feature];
  exception when others then
    v_tier := null;
  end;

  if coalesce(v_tier, '') not in ('free', 'pro') then
    v_tier := v_default_tier;
  end if;
  if v_tier = 'free' then
    return true;
  end if;

  if v_user is not null and public.has_role(v_user, 'admin'::public.app_role) then
    return true;
  end if;

  return exists (
    select 1
    from public.access_grants g
    where (g.user_id = v_user or (v_email <> '' and lower(coalesce(g.email, '')) = v_email))
      and (g.expires_at is null or g.expires_at > now())
      and coalesce(g.scope, 'all') in ('all', 'premium', 'content')
  );
end;
$$;

revoke all on function public.has_premium_feature(text) from public, authenticated;

-- Apply admin feature overrides to the same atomic quota ledger used by AI
-- generation. Setting a feature to "free" removes its quota; Pro defaults keep
-- the configured free allowance for non-subscribers.
create or replace function public.consume_feature(p_feature text, p_units integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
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
begin
  if v_user is null then
    return jsonb_build_object('allowed', false, 'reason', 'login_required', 'remaining', 0);
  end if;
  if p_units is null or p_units < 1 or p_units > 100 then
    return jsonb_build_object('allowed', false, 'reason', 'invalid_units', 'remaining', 0);
  end if;

  select public.has_role(v_user, 'admin'::public.app_role) into v_admin;
  if coalesce(v_admin, false) then
    return jsonb_build_object('allowed', true, 'reason', 'admin', 'unlimited', true);
  end if;

  select coalesce((
    select value = 'true'
    from public.app_settings
    where key = 'subscriptions_enabled'
    limit 1
  ), false) into v_subs;
  if not v_subs then
    return jsonb_build_object('allowed', true, 'reason', 'subscriptions_disabled', 'unlimited', true);
  end if;

  select exists (
    select 1 from public.access_grants g
    where (g.user_id = v_user or lower(coalesce(g.email, '')) = lower(coalesce(auth.jwt()->>'email', '')))
      and (g.expires_at is null or g.expires_at > now())
      and coalesce(g.scope, 'all') in ('all', 'premium', 'content')
  ) into v_paid;
  if v_paid then
    return jsonb_build_object('allowed', true, 'reason', 'active_plan', 'unlimited', true);
  end if;

  v_feature_key := case p_feature
    when 'ompath_ai_questions' then 'unlimitedAi'
    when 'ai_picture_questions' then 'unlimitedPictures'
    when 'ai_note_generation' then 'deepNotes'
    when 'ai_flashcard_generation' then 'aiFlashcards'
    when 'ai_mcq_generation' then 'aiMcqs'
    when 'ai_essay_generation' then 'aiEssayPractice'
    else null
  end;
  if v_feature_key is not null and public.has_premium_feature(v_feature_key) then
    return jsonb_build_object('allowed', true, 'reason', 'feature_free', 'unlimited', true);
  end if;

  case p_feature
    when 'ompath_ai_questions' then v_key := 'free_ompath_ai_daily'; v_period_type := 'day';
    when 'ai_note_generation' then v_key := 'free_ai_note_generation_weekly'; v_period_type := 'week';
    when 'ai_flashcard_generation' then v_key := 'free_ai_flashcard_generation_weekly'; v_period_type := 'week';
    when 'ai_mcq_generation' then v_key := 'free_ai_mcq_generation_weekly'; v_period_type := 'week';
    when 'ai_essay_generation' then v_key := 'free_ai_essay_generation_weekly'; v_period_type := 'week';
    when 'ai_picture_questions' then v_key := 'free_ai_picture_questions_daily'; v_period_type := 'day';
    when 'topic_page_generation' then v_key := 'free_topic_page_generation_weekly'; v_period_type := 'week';
    else
      return jsonb_build_object('allowed', false, 'reason', 'unknown_feature', 'remaining', 0);
  end case;

  select greatest(0, coalesce(nullif(value, '')::integer, 0))
    into v_limit
    from public.app_settings
    where key = v_key;
  if not found then
    v_limit := case v_key
      when 'free_ompath_ai_daily' then 8
      when 'free_ai_note_generation_weekly' then 2
      when 'free_ai_flashcard_generation_weekly' then 2
      when 'free_ai_mcq_generation_weekly' then 2
      when 'free_ai_essay_generation_weekly' then 2
      when 'free_ai_picture_questions_daily' then 15
      when 'free_topic_page_generation_weekly' then 1
      else 0
    end;
  end if;
  if v_limit = 0 then
    return jsonb_build_object('allowed', false, 'reason', 'upgrade_required', 'remaining', 0, 'limit', v_limit);
  end if;

  if v_period_type = 'week' then
    v_period := date_trunc('week', current_date)::date;
  end if;

  insert into public.feature_usage(user_id, feature, period_start, used, updated_at)
  values (v_user, p_feature, v_period, p_units, now())
  on conflict (user_id, feature, period_start)
  do update set used = public.feature_usage.used + excluded.used, updated_at = now()
  where public.feature_usage.used + excluded.used <= v_limit
  returning used into v_used;

  if v_used is null then
    select used into v_used
    from public.feature_usage
    where user_id = v_user and feature = p_feature and period_start = v_period;
    return jsonb_build_object('allowed', false, 'reason', 'quota_exhausted',
      'used', coalesce(v_used, 0), 'limit', v_limit, 'remaining', 0, 'period', v_period_type);
  end if;

  return jsonb_build_object('allowed', true, 'reason', 'free_allowance',
    'used', v_used, 'limit', v_limit, 'remaining', greatest(0, v_limit - v_used), 'period', v_period_type);
end;
$$;

revoke all on function public.consume_feature(text, integer) from public;
grant execute on function public.consume_feature(text, integer) to authenticated, service_role;

create or replace function public.get_topic_page(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public, auth
as $$
  select jsonb_build_object(
    'content',
    case
      when public.has_premium_feature('deepNotes') then t.content
      else coalesce(t.content, '{}'::jsonb) - 'deep'
    end,
    'reviewed', t.reviewed
  )
  from public.topic_pages t
  where t.slug = p_slug
    and t.status = 'published'
  limit 1;
$$;

revoke all on function public.get_topic_page(text) from public;
grant execute on function public.get_topic_page(text) to public, authenticated;

-- The admin deep-notes queue still needs full topic content. Keep that read
-- behind an explicit admin-only SECURITY DEFINER RPC.
create or replace function public.admin_topic_pages()
returns table (
  slug text,
  name text,
  category text,
  content jsonb,
  ai_review_status text
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin'::public.app_role) then
    return;
  end if;
  return query
    select t.slug, t.name, t.category, t.content, t.ai_review_status::text
    from public.topic_pages t
    where t.status = 'published'
    order by t.updated_at asc
    limit 2000;
end;
$$;

revoke all on function public.admin_topic_pages() from public;
grant execute on function public.admin_topic_pages() to authenticated;

-- Keep the public topic index available, but prevent clients from selecting the
-- content column directly and bypassing the entitlement-aware RPC.
revoke select on public.topic_pages from public, authenticated;
revoke select (content) on public.topic_pages from public, authenticated;
grant select (slug, name, category, status, updated_at)
  on public.topic_pages to public, authenticated;

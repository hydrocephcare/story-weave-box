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

revoke all on function public.has_premium_feature(text) from public, anon, authenticated;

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
grant execute on function public.get_topic_page(text) to anon, authenticated;

-- Keep the public topic index available, but prevent clients from selecting the
-- content column directly and bypassing the entitlement-aware RPC.
revoke select on public.topic_pages from anon, authenticated;
grant select (slug, name, category, status, updated_at)
  on public.topic_pages to anon, authenticated;

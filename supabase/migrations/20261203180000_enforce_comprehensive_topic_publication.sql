-- Enforce the same comprehensive topic-page standard at the database boundary.
-- The application uses this function for scheduled, manual and search-triggered publication.
create or replace function public.topic_page_is_comprehensive(p_content jsonb)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  section jsonb;
  section_text text;
  teaching_text text;
  teaching_words int;
  bullet_count int;
  row_count int;
  structured_words int;
  paragraph_words int;
begin
  if p_content is null or jsonb_typeof(p_content) <> 'object'
     or coalesce(p_content->>'medical','false') <> 'true'
     or coalesce(p_content->'aiReview'->>'status','') <> 'passed'
     or length(trim(coalesce(p_content->'aiReview'->>'model',''))) = 0
     or length(trim(coalesce(p_content->>'clinicalScope',''))) < 20
     or length(trim(coalesce(p_content->>'summary',''))) < 100
     or coalesce(jsonb_typeof(p_content->'sections'),'') <> 'array'
     or jsonb_array_length(p_content->'sections') < 9
     or coalesce(jsonb_typeof(p_content->'exam'),'') <> 'array'
     or jsonb_array_length(p_content->'exam') < 8
     or coalesce(jsonb_typeof(p_content->'faq'),'') <> 'array'
     or jsonb_array_length(p_content->'faq') < 3
     or coalesce(jsonb_typeof(p_content->'mcqs'),'') <> 'array'
     or jsonb_array_length(p_content->'mcqs') < 8
     or coalesce(jsonb_typeof(p_content->'saqs'),'') <> 'array'
     or jsonb_array_length(p_content->'saqs') < 3
     or coalesce(jsonb_typeof(p_content->'essays'),'') <> 'array'
     or jsonb_array_length(p_content->'essays') < 1 then
    return false;
  end if;

  if jsonb_typeof(p_content->'aiReview'->'issues') = 'array'
     and exists (
       select 1 from jsonb_array_elements(p_content->'aiReview'->'issues') issue
       where issue->>'severity' in ('high','medium')
     ) then
    return false;
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_content->'exam') item
    where coalesce(item #>> '{}','') not like '%—%'
  ) then
    return false;
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_content->'faq') item
    where length(trim(coalesce(item->>'q',''))) < 8
       or length(trim(coalesce(item->>'a',''))) < 20
  ) then
    return false;
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_content->'mcqs') item
    where length(trim(coalesce(item->>'q',''))) < 12
       or coalesce(jsonb_typeof(item->'o'),'') <> 'array'
       or jsonb_array_length(item->'o') <> 5
       or coalesce(item->>'a','') !~ '^[0-4]$'
       or length(trim(coalesce(item->>'e',''))) < 20
       or exists (select 1 from jsonb_array_elements_text(item->'o') opt(value) where length(trim(opt.value)) = 0)
  ) then
    return false;
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_content->'saqs') item
    where length(trim(coalesce(item->>'q',''))) < 12
       or length(trim(coalesce(item->>'answer',''))) < 60
  ) then
    return false;
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_content->'essays') item
    where length(trim(coalesce(item->>'q',''))) < 12
       or length(trim(coalesce(item->>'answer',''))) < 60
  ) then
    return false;
  end if;

  teaching_text := coalesce(p_content->>'summary','');
  for section in select value from jsonb_array_elements(p_content->'sections') loop
    if length(trim(coalesce(section->>'h',''))) < 3 then return false; end if;
    select count(*) into bullet_count
      from jsonb_array_elements_text(coalesce(section->'b','[]'::jsonb)) bullet(value)
      where length(trim(bullet.value)) >= 8;
    select count(*) into row_count
      from jsonb_array_elements(coalesce(section->'t','[]'::jsonb)) tbl(value)
      where length(trim(coalesce(tbl.value->>'a',''))) >= 2
        and length(trim(coalesce(tbl.value->>'b',''))) >= 12;
    select count(*) into structured_words
      from regexp_split_to_table(trim(concat_ws(' ',
        (select string_agg(value,' ') from jsonb_array_elements_text(coalesce(section->'b','[]'::jsonb)) bullet(value)),
        (select string_agg(concat_ws(' ',tbl.value->>'a',tbl.value->>'b'),' ')
          from jsonb_array_elements(coalesce(section->'t','[]'::jsonb)) tbl(value))
      )), '\s+') token(value)
      where token.value <> '';
    select count(*) into paragraph_words
      from regexp_split_to_table(trim(coalesce(section->>'p','')), '\s+') token(value)
      where token.value <> '';

    if bullet_count < 3 and row_count < 2 then return false; end if;
    if structured_words < 24 and paragraph_words < 35 then return false; end if;

    select concat_ws(' ', section->>'h', section->>'p',
      (select string_agg(value,' ') from jsonb_array_elements_text(coalesce(section->'b','[]'::jsonb)) bullet(value)),
      (select string_agg(concat_ws(' ',tbl.value->>'a',tbl.value->>'b'),' ')
        from jsonb_array_elements(coalesce(section->'t','[]'::jsonb)) tbl(value))
    ) into section_text;
    teaching_text := teaching_text || ' ' || coalesce(section_text,'');
  end loop;

  select count(*) into teaching_words
    from regexp_split_to_table(trim(teaching_text), '\s+') token(value)
    where token.value <> '';
  return teaching_words >= 700;
exception when others then
  return false;
end;
$$;

revoke all on function public.topic_page_is_comprehensive(jsonb) from public;

create or replace function public.publish_topic_page(
  p_slug text, p_name text, p_category text, p_content jsonb, p_model text default 'groq'
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  existing public.topic_pages%rowtype;
  today_count int;
  as_text text;
  review_model text;
  review_rounds smallint;
  generator text;
begin
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug) > 80 then
    return jsonb_build_object('ok', false, 'reason', 'slug');
  end if;
  if p_name is null or length(p_name) < 3 or length(p_name) > 80 or p_name ~ '[<>]' then
    return jsonb_build_object('ok', false, 'reason', 'name');
  end if;
  if p_content is null or jsonb_typeof(p_content) <> 'object' or pg_column_size(p_content) > 60000 then
    return jsonb_build_object('ok', false, 'reason', 'size');
  end if;
  if not public.topic_page_is_comprehensive(p_content) then
    return jsonb_build_object('ok', false, 'reason', 'incomplete_or_unreviewed');
  end if;

  review_model := left(p_content->'aiReview'->>'model', 60);
  review_rounds := case
    when coalesce(p_content->'aiReview'->>'fixRounds', '0') in ('0','1','2')
      then coalesce(p_content->'aiReview'->>'fixRounds','0')::smallint
    else 0
  end;
  generator := left(coalesce(nullif(p_content->>'model',''), p_model, 'groq'), 60);
  as_text := p_content::text;
  if as_text ~* '(https?:|www\.|<[a-z/!]|javascript:|onerror\s*=|data:text)' then
    return jsonb_build_object('ok', false, 'reason', 'unsafe');
  end if;

  select * into existing from public.topic_pages where slug = p_slug;
  if found and existing.status = 'published'
     and public.topic_page_is_comprehensive(existing.content) then
    return jsonb_build_object('ok', true, 'existing', true);
  end if;

  if not found then
    select count(*) into today_count from public.topic_pages where created_at > now() - interval '1 day';
    if today_count >= 150 then
      return jsonb_build_object('ok', false, 'reason', 'busy');
    end if;
  end if;

  insert into public.topic_pages (
    slug, name, category, status, content, model, reviewed, updated_at,
    generator_model, ai_review_status, ai_review_model, ai_reviewed_at, ai_review_fix_rounds
  )
  values (
    p_slug, p_name, left(coalesce(p_category,''),60), 'published', p_content,
    generator, false, now(), generator, 'passed', review_model, now(), review_rounds
  )
  on conflict (slug) do update
    set name = excluded.name,
        category = excluded.category,
        content = excluded.content,
        status = 'published',
        model = excluded.model,
        reviewed = false,
        updated_at = now(),
        generator_model = excluded.generator_model,
        ai_review_status = excluded.ai_review_status,
        ai_review_model = excluded.ai_review_model,
        ai_reviewed_at = excluded.ai_reviewed_at,
        ai_review_fix_rounds = excluded.ai_review_fix_rounds
    where public.topic_pages.status <> 'published'
       or not public.topic_page_is_comprehensive(public.topic_pages.content);

  return jsonb_build_object('ok', true, 'existing', false);
end;
$$;

revoke all on function public.publish_topic_page(text, text, text, jsonb, text) from public;
grant execute on function public.publish_topic_page(text, text, text, jsonb, text) to anon, authenticated;

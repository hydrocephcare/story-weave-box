-- Minimal server-only rate-limit metadata for public topic-page submissions.
-- Topic content itself remains in Neon topic_pages; no article bodies or media are stored here.
create table if not exists public.topic_submission_limits (
  ip_hash text not null check (ip_hash ~ '^[a-f0-9]{64}$'),
  window_start timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  primary key (ip_hash, window_start)
);

alter table public.topic_submission_limits enable row level security;
revoke all on public.topic_submission_limits from public, anon, authenticated;

create or replace function public.consume_public_topic_submission(
  p_ip_hash text,
  p_hourly_limit integer default 5
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
  v_limit integer := greatest(1, least(coalesce(p_hourly_limit, 5), 20));
  v_window timestamptz := date_trunc('hour', now());
begin
  if p_ip_hash is null or p_ip_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('allowed', false, 'reason', 'invalid_client');
  end if;

  insert into public.topic_submission_limits (ip_hash, window_start, request_count)
  values (p_ip_hash, v_window, 1)
  on conflict (ip_hash, window_start) do update
    set request_count = public.topic_submission_limits.request_count + 1
    where public.topic_submission_limits.request_count < v_limit
  returning request_count into v_count;

  if v_count is null then
    return jsonb_build_object('allowed', false, 'reason', 'rate_limited', 'limit', v_limit);
  end if;

  return jsonb_build_object(
    'allowed', true,
    'used', v_count,
    'remaining', greatest(0, v_limit - v_count),
    'window_start', v_window
  );
end;
$$;

revoke all on function public.consume_public_topic_submission(text, integer) from public, anon, authenticated;
grant execute on function public.consume_public_topic_submission(text, integer) to service_role;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'neondb_owner') then
    execute 'grant execute on function public.consume_public_topic_submission(text, integer) to neondb_owner';
  end if;
end
$$;

create index if not exists topic_submission_limits_window_idx
  on public.topic_submission_limits (window_start);

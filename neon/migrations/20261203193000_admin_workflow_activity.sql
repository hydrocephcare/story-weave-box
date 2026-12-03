-- Persist GitHub Actions outcomes in Neon for the OmpathStudy admin activity dashboard.
create table if not exists public.admin_workflow_runs (
  id uuid primary key default gen_random_uuid(),
  github_run_id bigint not null unique,
  run_attempt integer not null default 1,
  run_number integer not null default 0,
  workflow_name text not null,
  workflow_file text not null,
  event_name text not null,
  status text not null check (status in ('queued','in_progress','success','failure','cancelled')),
  run_url text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  success_steps integer not null default 0,
  failed_steps integer not null default 0,
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists admin_workflow_runs_started_idx
  on public.admin_workflow_runs (started_at desc);
create index if not exists admin_workflow_runs_status_idx
  on public.admin_workflow_runs (status, started_at desc);

create table if not exists public.admin_workflow_notifications (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null unique references public.admin_workflow_runs(id) on delete cascade,
  severity text not null default 'high' check (severity in ('normal','high','urgent')),
  title text not null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  resolved_at timestamptz
);
create index if not exists admin_workflow_notifications_unread_idx
  on public.admin_workflow_notifications (created_at desc)
  where read_at is null and resolved_at is null;

alter table public.admin_workflow_runs enable row level security;
alter table public.admin_workflow_notifications enable row level security;
drop policy if exists admin_workflow_runs_admin_read on public.admin_workflow_runs;
create policy admin_workflow_runs_admin_read on public.admin_workflow_runs
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
drop policy if exists admin_workflow_notifications_admin_read on public.admin_workflow_notifications;
create policy admin_workflow_notifications_admin_read on public.admin_workflow_notifications
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
drop policy if exists admin_workflow_notifications_admin_update on public.admin_workflow_notifications;
create policy admin_workflow_notifications_admin_update on public.admin_workflow_notifications
  for update to authenticated using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));
grant select on public.admin_workflow_runs, public.admin_workflow_notifications to authenticated;
grant update (read_at) on public.admin_workflow_notifications to authenticated;

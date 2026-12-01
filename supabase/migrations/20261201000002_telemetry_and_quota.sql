-- DryRun telemetry & per-user daily live quota tables

create table if not exists public.live_usage_daily (
  user_key text not null,
  usage_date date not null default current_date,
  used_seconds integer not null default 0 check (used_seconds >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_key, usage_date)
);

create index if not exists idx_live_usage_date
  on public.live_usage_daily(usage_date desc, used_seconds desc);

alter table public.live_usage_daily enable row level security;

drop policy if exists "live_usage_select_own" on public.live_usage_daily;
create policy "live_usage_select_own" on public.live_usage_daily
  for select using (auth.uid()::text = user_key or ('user:' || auth.uid()::text) = user_key);

create table if not exists public.telemetry_metrics (
  id uuid primary key default gen_random_uuid(),
  user_key text,
  session_id text,
  metric_name text not null check (
    metric_name in (
      'time_to_first_audio',
      'tool_call_to_first_pixel',
      'interruption_latency',
      'verify_latency'
    )
  ),
  value_ms numeric(10, 2) not null check (value_ms >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_telemetry_metric_created
  on public.telemetry_metrics(metric_name, created_at desc);

alter table public.telemetry_metrics enable row level security;

drop policy if exists "telemetry_select_own" on public.telemetry_metrics;
create policy "telemetry_select_own" on public.telemetry_metrics
  for select using (auth.uid()::text = user_key or ('user:' || auth.uid()::text) = user_key);

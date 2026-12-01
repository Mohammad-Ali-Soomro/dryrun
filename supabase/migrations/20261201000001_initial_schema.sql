-- DryRun initial schema: profiles, sessions, attempts, progress, RLS, and ink-snapshots storage bucket.

create extension if not exists pgcrypto;

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  streak_days integer not null default 0,
  last_studied_on date,
  total_study_seconds integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Sessions (incremental 3s autosave + full replay state)
create table if not exists public.sessions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id text,
  title text not null default 'Untitled Session',
  course text,
  problem jsonb not null default '{}'::jsonb,
  lesson_plan jsonb not null default '{}'::jsonb,
  board_ops jsonb not null default '[]'::jsonb,
  transcript jsonb not null default '[]'::jsonb,
  mode text not null default 'teach' check (mode in ('teach', 'mock', 'viva')),
  score numeric(5,2),
  duration_seconds integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_sessions_user_updated
  on public.sessions(user_id, updated_at desc);

-- 3. Attempts (per-step verification + optional private ink snapshot path)
create table if not exists public.attempts (
  id text primary key,
  session_id text not null references public.sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  step_id text not null,
  verdict text not null check (verdict in ('correct', 'partial', 'incorrect', 'unreadable')),
  hints_used integer not null default 0,
  attempts integer not null default 1,
  ink_path text,
  created_at timestamptz not null default now()
);

create index if not exists idx_attempts_session
  on public.attempts(session_id, created_at asc);

create index if not exists idx_attempts_user
  on public.attempts(user_id, created_at desc);

-- 4. Topic Mastery Progress
create table if not exists public.progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id text not null,
  mastery numeric(5,2) not null default 0 check (mastery >= 0 and mastery <= 100),
  attempts_count integer not null default 0,
  hints_total integer not null default 0,
  study_seconds integer not null default 0,
  last_seen timestamptz not null default now(),
  unique (user_id, topic_id)
);

create index if not exists idx_progress_user_mastery
  on public.progress(user_id, mastery asc);

-- Updated-at maintenance trigger
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_sessions_updated_at on public.sessions;
create trigger trg_sessions_updated_at
  before update on public.sessions
  for each row execute function public.touch_updated_at();

-- Auto-create profile row on Google OAuth signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', new.email),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.attempts enable row level security;
alter table public.progress enable row level security;

-- Profiles RLS
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Sessions RLS
drop policy if exists "sessions_select_own" on public.sessions;
create policy "sessions_select_own" on public.sessions
  for select using (auth.uid() = user_id);

drop policy if exists "sessions_insert_own" on public.sessions;
create policy "sessions_insert_own" on public.sessions
  for insert with check (auth.uid() = user_id);

drop policy if exists "sessions_update_own" on public.sessions;
create policy "sessions_update_own" on public.sessions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "sessions_delete_own" on public.sessions;
create policy "sessions_delete_own" on public.sessions
  for delete using (auth.uid() = user_id);

-- Attempts RLS
drop policy if exists "attempts_select_own" on public.attempts;
create policy "attempts_select_own" on public.attempts
  for select using (auth.uid() = user_id);

drop policy if exists "attempts_insert_own" on public.attempts;
create policy "attempts_insert_own" on public.attempts
  for insert with check (auth.uid() = user_id);

drop policy if exists "attempts_update_own" on public.attempts;
create policy "attempts_update_own" on public.attempts
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "attempts_delete_own" on public.attempts;
create policy "attempts_delete_own" on public.attempts
  for delete using (auth.uid() = user_id);

-- Progress RLS
drop policy if exists "progress_select_own" on public.progress;
create policy "progress_select_own" on public.progress
  for select using (auth.uid() = user_id);

drop policy if exists "progress_insert_own" on public.progress;
create policy "progress_insert_own" on public.progress
  for insert with check (auth.uid() = user_id);

drop policy if exists "progress_update_own" on public.progress;
create policy "progress_update_own" on public.progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "progress_delete_own" on public.progress;
create policy "progress_delete_own" on public.progress
  for delete using (auth.uid() = user_id);

-- Private storage bucket for student ink PNG snapshots
insert into storage.buckets (id, name, public)
values ('ink-snapshots', 'ink-snapshots', false)
on conflict (id) do nothing;

drop policy if exists "ink_snapshots_select_own" on storage.objects;
create policy "ink_snapshots_select_own" on storage.objects
  for select
  using (
    bucket_id = 'ink-snapshots'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "ink_snapshots_insert_own" on storage.objects;
create policy "ink_snapshots_insert_own" on storage.objects
  for insert
  with check (
    bucket_id = 'ink-snapshots'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "ink_snapshots_update_own" on storage.objects;
create policy "ink_snapshots_update_own" on storage.objects
  for update
  using (
    bucket_id = 'ink-snapshots'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "ink_snapshots_delete_own" on storage.objects;
create policy "ink_snapshots_delete_own" on storage.objects
  for delete
  using (
    bucket_id = 'ink-snapshots'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

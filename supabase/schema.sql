-- StickBreak Quest — Supabase schema (idempotent)
-- Run this in Supabase SQL Editor (whole file, top to bottom). Safe to re-run.
-- Free tier only. No service-role key is used by the frontend.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  team_code text,
  coins int not null default 0,
  streak int not null default 0,
  total_breaks int not null default 0,
  breaks_today int not null default 0,
  breaks_date date,
  level int not null default 1,
  owned jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.breaks_log (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists breaks_log_user_created_idx
  on public.breaks_log (user_id, created_at);

create index if not exists profiles_team_code_idx
  on public.profiles (team_code);

alter table public.profiles enable row level security;
alter table public.breaks_log enable row level security;

-- profiles: any authenticated user can read (leaderboard). Only own row can be written.
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select to authenticated using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert to authenticated with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

-- breaks_log: insert/select own rows only. Team totals use the security-definer function below.
drop policy if exists "breaks_log_insert_own" on public.breaks_log;
create policy "breaks_log_insert_own"
  on public.breaks_log for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "breaks_log_select_own" on public.breaks_log;
create policy "breaks_log_select_own"
  on public.breaks_log for select to authenticated using (auth.uid() = user_id);

-- Security-definer helper: total breaks this week (Monday-based) for a team.
-- Needed because breaks_log rows of other users are not directly readable.
create or replace function public.team_breaks_this_week(p_team_code text)
returns int
language sql
security definer
set search_path = public
as $$
  select count(*)::int
  from public.breaks_log bl
  join public.profiles p on p.id = bl.user_id
  where p.team_code = p_team_code
    and bl.created_at >= date_trunc('week', now());
$$;

grant execute on function public.team_breaks_this_week(text) to authenticated;
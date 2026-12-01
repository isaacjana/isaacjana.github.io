-- Steady Ticks: run this once in Supabase → SQL Editor → New query → Run.
-- One row per signed-in person, holding their whole tracker as JSON.

create table if not exists public.steady_ticks (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb       not null,
  updated_at timestamptz not null default now()
);

-- Lock the table down, then allow each person to touch only their own row.
alter table public.steady_ticks enable row level security;

drop policy if exists "read own"   on public.steady_ticks;
drop policy if exists "insert own" on public.steady_ticks;
drop policy if exists "update own" on public.steady_ticks;
drop policy if exists "delete own" on public.steady_ticks;

create policy "read own"   on public.steady_ticks for select to authenticated using (user_id = (select auth.uid()));
create policy "insert own" on public.steady_ticks for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update own" on public.steady_ticks for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own" on public.steady_ticks for delete to authenticated using (user_id = (select auth.uid()));

-- Signed-in users only. Logged-out visitors (anon) get nothing.
revoke all on public.steady_ticks from anon;
grant select, insert, update, delete on public.steady_ticks to authenticated;

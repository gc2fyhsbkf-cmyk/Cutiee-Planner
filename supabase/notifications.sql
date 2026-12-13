-- ============================================================
--  Our Home: notifications add-on. Run AFTER setup.sql.
--  Paste ALL of this into Supabase → SQL Editor → Run.
--  Safe to run again.
-- ============================================================

-- Timer + web requests, built into Supabase (used for the morning summary).
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Private settings the notify function makes for itself (keys + a password for the timer).
create table if not exists public.push_config (
  id            int primary key default 1 check (id = 1),
  vapid_public  text,
  vapid_private jsonb,
  cron_secret   text not null default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
);
insert into public.push_config (id) values (1) on conflict (id) do nothing;
alter table public.push_config enable row level security;   -- no policies: only the function can read it
revoke all on public.push_config from anon, authenticated;

-- One row per phone that has notifications switched on.
create table if not exists public.push_subs (
  endpoint      text primary key,
  household_id  uuid not null references public.households(id) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sub           jsonb not null,
  prefs         jsonb not null default '{}'::jsonb,
  updated_at    timestamptz not null default now()
);
alter table public.push_subs enable row level security;
drop policy if exists "own phones" on public.push_subs;
create policy "own phones" on public.push_subs for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_member(household_id));
grant select, insert, update, delete on public.push_subs to authenticated;

-- The function runs as the "service role": make sure it can read what it needs.
grant all on public.push_config, public.push_subs to service_role;
grant select on public.households, public.members, public.records to service_role;

-- Starts (or updates) the hourly timer. Only the notify function can call this.
create or replace function public.ensure_push_cron(p_url text) returns void
language plpgsql security definer set search_path = public as $$
declare
  s text;
begin
  select cron_secret into s from public.push_config where id = 1;
  perform cron.schedule(
    'our-home-hourly',
    '2 * * * *',
    format(
      'select net.http_post(url := %L, headers := jsonb_build_object(%L, %L, %L, %L), body := %L::jsonb, timeout_milliseconds := 20000)',
      p_url, 'Content-Type', 'application/json', 'x-cron-secret', s, '{"action":"hourly"}'
    )
  );
end $$;
revoke all on function public.ensure_push_cron(text) from public, anon, authenticated;
grant execute on function public.ensure_push_cron(text) to service_role;

-- Done! You should see "Success. No rows returned".

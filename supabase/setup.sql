-- ============================================================
--  Our Home: shared database for two (or more) phones.
--  Paste ALL of this into Supabase → SQL Editor → Run.
--  Safe to run again: it won't delete anything.
-- ============================================================

-- A "home" that phones share, with a join code.
create table if not exists public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'Our Home',
  code        text not null unique,
  created_at  timestamptz not null default now()
);

-- Who belongs to which home.
create table if not exists public.members (
  household_id  uuid not null references public.households(id) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  display_name  text not null default '',
  joined_at     timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- Everything in the app (rooms, jobs, stock, list, receipts, meals…), one row per thing.
create table if not exists public.records (
  household_id  uuid not null references public.households(id) on delete cascade,
  kind          text not null,
  id            text not null,
  data          jsonb,
  deleted       boolean not null default false,
  updated_at    timestamptz not null default now(),
  updated_by    uuid default auth.uid(),
  device        text,
  primary key (household_id, kind, id)
);

-- Stamp who/when on every change.
create or replace function public.stamp_record() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists stamp_record on public.records;
create trigger stamp_record before insert or update on public.records
  for each row execute function public.stamp_record();

-- Is the signed-in person part of this home?
create or replace function public.is_member(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members m where m.household_id = h and m.user_id = auth.uid());
$$;

-- Lock everything down: only members can see or change their home's data.
alter table public.households enable row level security;
alter table public.members    enable row level security;
alter table public.records    enable row level security;

drop policy if exists "members read home"     on public.households;
drop policy if exists "members rename home"   on public.households;
drop policy if exists "members see members"   on public.members;
drop policy if exists "edit own name"         on public.members;
drop policy if exists "members use records"   on public.records;

create policy "members read home"   on public.households for select to authenticated using (public.is_member(id));
create policy "members rename home" on public.households for update to authenticated using (public.is_member(id)) with check (public.is_member(id));
create policy "members see members" on public.members    for select to authenticated using (public.is_member(household_id));
create policy "edit own name"       on public.members    for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "members use records" on public.records    for all    to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id));

grant select, update on public.households to authenticated;
grant select, update on public.members    to authenticated;
grant select, insert, update, delete on public.records to authenticated;

-- Start a new home (first phone). Returns the home with its join code.
create or replace function public.create_household(p_name text, p_display text)
returns public.households
language plpgsql security definer set search_path = public as $$
declare
  h public.households;
  c text;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.households where code = c);
  end loop;
  insert into public.households (name, code) values (coalesce(nullif(trim(p_name), ''), 'Our Home'), c) returning * into h;
  insert into public.members (household_id, user_id, display_name) values (h.id, auth.uid(), coalesce(trim(p_display), ''));
  return h;
end $$;

-- Join an existing home with its code (second phone).
create or replace function public.join_household(p_code text, p_display text)
returns public.households
language plpgsql security definer set search_path = public as $$
declare
  h public.households;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  select * into h from public.households where code = upper(trim(p_code));
  if h.id is null then raise exception 'No home found with that code. Check it and try again.'; end if;
  insert into public.members (household_id, user_id, display_name) values (h.id, auth.uid(), coalesce(trim(p_display), ''))
    on conflict (household_id, user_id) do update set display_name = excluded.display_name;
  return h;
end $$;

revoke all on function public.create_household(text, text) from public, anon;
revoke all on function public.join_household(text, text)   from public, anon;
grant execute on function public.create_household(text, text) to authenticated;
grant execute on function public.join_household(text, text)   to authenticated;
grant execute on function public.is_member(uuid)              to authenticated;

-- Live updates: tell the other phone the moment something changes.
do $$
begin
  alter publication supabase_realtime add table public.records;
exception when duplicate_object then null;
end $$;

-- Done! You should see "Success. No rows returned".

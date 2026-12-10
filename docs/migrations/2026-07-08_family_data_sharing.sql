-- Family data sharing for the honey module.
--
-- Root cause of "sister sees an empty dashboard": every honey table's RLS
-- policy is `auth.uid() = user_id` (strict ownership). Dad's data belongs to
-- his auth user_id; Aya has her own separate Supabase account, so every
-- query legitimately returns zero rows for her — the page loads fine, the
-- data is just invisible to her account. `user_permissions` only gates which
-- PAGES a user may open (module = 'honey' vs 'real_estate'); it never gated
-- the DATA within a page. This migration adds that missing layer.
--
-- Design: a `data_access` grant table (owner -> viewer, per module) plus a
-- `has_data_access()` helper used in place of the old `auth.uid() = user_id`
-- check. Confirmed the web dashboard only SELECTs/UPDATEs/DELETEs existing
-- honey rows (never INSERTs), so one rule covers view + edit + delete with
-- no app-code changes.
--
-- Run this whole file once in the Supabase SQL editor.

-- 1. Grant table ---------------------------------------------------------

create table if not exists data_access (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users(id) on delete cascade,
  viewer_id  uuid not null references auth.users(id) on delete cascade,
  module     text not null,
  created_at timestamptz not null default now(),
  unique (owner_id, viewer_id, module)
);

alter table data_access enable row level security;

drop policy if exists "owners manage their grants" on data_access;
create policy "owners manage their grants" on data_access
  for all
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "viewers see grants to them" on data_access;
create policy "viewers see grants to them" on data_access
  for select
  using (auth.uid() = viewer_id);

-- 2. Helper: true if auth.uid() may access target_user_id's rows in `mod` --
-- security definer so the check works even though callers can't necessarily
-- read every data_access row directly (RLS above only exposes their own).

create or replace function has_data_access(target_user_id uuid, mod text)
returns boolean
language sql
security definer
stable
as $$
  select auth.uid() = target_user_id
    or exists (
      select 1 from data_access
      where owner_id  = target_user_id
        and viewer_id = auth.uid()
        and module    = mod
    );
$$;

-- 3. Replace strict-ownership policies on every honey table with the
--    sharing-aware check. Same USING and WITH CHECK expression: a shared
--    viewer can read, update, and delete the owner's existing rows (their
--    own inserts still carry their own user_id from the mobile app, which
--    is fine — they're never the ones creating rows via the web dashboard).

drop policy if exists "own data" on apiaries;
create policy "own data" on apiaries
  for all using (has_data_access(user_id, 'honey'))
  with check (has_data_access(user_id, 'honey'));

drop policy if exists "own data" on hives;
create policy "own data" on hives
  for all using (has_data_access(user_id, 'honey'))
  with check (has_data_access(user_id, 'honey'));

drop policy if exists "own data" on harvests;
create policy "own data" on harvests
  for all using (has_data_access(user_id, 'honey'))
  with check (has_data_access(user_id, 'honey'));

drop policy if exists "own data" on inspections;
create policy "own data" on inspections
  for all using (has_data_access(user_id, 'honey'))
  with check (has_data_access(user_id, 'honey'));

drop policy if exists "own data" on transit_logs;
create policy "own data" on transit_logs
  for all using (has_data_access(user_id, 'honey'))
  with check (has_data_access(user_id, 'honey'));

drop policy if exists "own data" on health_treatments;
create policy "own data" on health_treatments
  for all using (has_data_access(user_id, 'honey'))
  with check (has_data_access(user_id, 'honey'));

drop policy if exists "own data" on honey_financials;
create policy "own data" on honey_financials
  for all using (has_data_access(user_id, 'honey'))
  with check (has_data_access(user_id, 'honey'));

drop policy if exists "Users own their hive_expenses" on hive_expenses;
create policy "Users own their hive_expenses" on hive_expenses
  for all using (has_data_access(user_id, 'honey'))
  with check (has_data_access(user_id, 'honey'));

drop policy if exists "Users own their visit_logs" on visit_logs;
create policy "Users own their visit_logs" on visit_logs
  for all using (has_data_access(user_id, 'honey'))
  with check (has_data_access(user_id, 'honey'));

drop policy if exists "Users own their host_payments" on host_payments;
create policy "Users own their host_payments" on host_payments
  for all using (has_data_access(user_id, 'honey'))
  with check (has_data_access(user_id, 'honey'));

-- real_estate tables (properties, leases, rent_payments, acquisition_costs,
-- maintenance_costs, sales) already use qual = true ("auth_only") — no
-- per-owner scoping there, so nothing to change for that module.

-- 4. Example grant — run separately, after finding both emails with:
--      select id, name, email from profiles order by name;
--
-- insert into data_access (owner_id, viewer_id, module)
-- select owner.id, viewer.id, 'honey'
-- from profiles owner, profiles viewer
-- where owner.email  = 'DAD_EMAIL_HERE'
--   and viewer.email = 'AYA_EMAIL_HERE'
-- on conflict do nothing;

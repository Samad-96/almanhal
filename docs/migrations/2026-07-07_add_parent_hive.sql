-- A6 (feedback session 01): track hive lineage when a hive splits.
-- Run this in the Supabase SQL editor. The app feature-detects the column:
-- the "parent hive" picker in the hive-edit screen appears only after this ran.

alter table hives
  add column if not exists parent_hive_id uuid references hives(hive_id) on delete set null;

comment on column hives.parent_hive_id is
  'The hive this one split from (origin = split). Session-01 decision: keep lineage even though optional.';

-- Repairs the first version of 2026-12-25_new_design.sql. Run once; saved orders stay.
-- Its primary key made the API see two links between hives and apiaries, so
-- screens that load a hive with its apiary failed (also in the older app).
begin;
alter table hive_positions add column if not exists position_id uuid not null default gen_random_uuid();
alter table hive_positions drop constraint if exists hive_positions_pkey;
alter table hive_positions add constraint hive_positions_pkey primary key (position_id);
alter table hive_positions drop constraint if exists hive_positions_apiary_id_hive_id_key;
alter table hive_positions add constraint hive_positions_apiary_id_hive_id_key unique (apiary_id, hive_id);
commit;
notify pgrst, 'reload schema';

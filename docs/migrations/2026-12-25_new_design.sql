-- New design. Only adds things; nothing existing is changed.
-- Run this whole file once in the Supabase SQL editor.

-- 1. The harvest form asked for the honey quality, but there was no column for it.
alter table harvests add column if not exists quality text;

-- 2. Where each hive stands, per stay. After a move the new place starts empty
--    and the old one keeps its picture. row_no 0 = top row, col_no 0 = right end.
create table if not exists hive_positions (
  apiary_id uuid not null references apiaries(apiary_id) on delete cascade,
  hive_id   uuid not null references hives(hive_id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  row_no    smallint not null,
  col_no    smallint not null,
  -- Not a primary key on (apiary_id, hive_id): the API would then see a second link
  -- between hives and apiaries and refuse every "hive with its apiary" request.
  position_id uuid primary key default gen_random_uuid(),
  unique (apiary_id, hive_id)
);
alter table hive_positions enable row level security;
drop policy if exists "own data" on hive_positions;
create policy "own data" on hive_positions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

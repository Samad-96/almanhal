-- The harvest form asked for the honey quality, but there was no column for it.
-- The field appears in the app once this ran.
alter table harvests add column if not exists quality text;

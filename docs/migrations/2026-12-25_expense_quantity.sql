-- How much was bought: 2 queens, 3 kg wax. Both may stay empty; nothing existing changes.
alter table hive_expenses
  add column if not exists quantity numeric check (quantity > 0),
  add column if not exists unit text;
notify pgrst, 'reload schema';

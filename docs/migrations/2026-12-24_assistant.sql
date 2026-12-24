-- Assistant ("رفيق"): conversation, memory, tasks and proposals.
-- Only adds new tables; nothing existing is changed.
-- Run this whole file once in the Supabase SQL editor.

create table if not exists assistant_messages (
  message_id uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null check (role in ('user', 'assistant')),
  content    text not null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists assistant_messages_user_time on assistant_messages (user_id, created_at desc);

create table if not exists assistant_memory (
  memory_id  uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  hive_id    uuid references hives(hive_id) on delete cascade,
  content    text not null,
  created_at timestamptz not null default now()
);
create index if not exists assistant_memory_user on assistant_memory (user_id);

create table if not exists tasks (
  task_id    uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  apiary_id  uuid references apiaries(apiary_id) on delete cascade,
  hive_id    uuid references hives(hive_id) on delete cascade,
  title      text not null,
  due_date   date not null,
  notes      text,
  done_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists tasks_user_due on tasks (user_id, due_date);

-- A record the assistant prepared. It reaches the real table only after the
-- user confirmed it: pending -> saving -> saved, or pending -> rejected.
create table if not exists assistant_proposals (
  proposal_id uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null,
  payload     jsonb not null,
  summary     text not null,
  status      text not null default 'pending' check (status in ('pending', 'saving', 'saved', 'rejected')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
create index if not exists assistant_proposals_user on assistant_proposals (user_id, status);

-- Everyone sees only their own rows.
do $$
declare t text;
begin
  foreach t in array array['assistant_messages', 'assistant_memory', 'tasks', 'assistant_proposals'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "own data" on %I', t);
    execute format('create policy "own data" on %I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

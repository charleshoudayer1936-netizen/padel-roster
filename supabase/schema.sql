-- Padel Roster schema
-- Run this in the Supabase SQL editor (Project > SQL Editor > New query)

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  time time not null,
  location text,
  created_at timestamptz not null default now()
);

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  slot_number int not null check (slot_number between 1 and 4),
  name text not null,
  created_at timestamptz not null default now(),
  unique (session_id, slot_number)
);

-- Enable Row Level Security
alter table sessions enable row level security;
alter table players enable row level security;

-- This app has no login: anyone with the public anon key can read/write.
-- That matches the "no login required, anyone can join/create/cancel" requirement.
create policy "Public read sessions" on sessions
  for select using (true);

create policy "Public insert sessions" on sessions
  for insert with check (true);

create policy "Public delete sessions" on sessions
  for delete using (true);

create policy "Public read players" on players
  for select using (true);

create policy "Public insert players" on players
  for insert with check (true);

create policy "Public delete players" on players
  for delete using (true);

-- Realtime (optional but nice): allow clients to subscribe to changes
alter publication supabase_realtime add table sessions;
alter publication supabase_realtime add table players;

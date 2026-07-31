-- Padel Roster schema (full, current state)
-- This reflects what's actually live on the project behind
-- padel-roster.vercel.app. It's for reference / disaster recovery — the
-- live database was updated directly via migrations, not by running this
-- file. If you ever need to rebuild from scratch on a fresh Supabase
-- project, run this whole file once in the SQL Editor after enabling the
-- Email auth provider (on by default for new projects).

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
  slot_number int,
  waitlist_position int,
  name text not null,
  email text,
  user_id uuid references auth.users(id) on delete cascade,
  reminder_sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint players_slot_number_check
    check (slot_number is null or (slot_number >= 1 and slot_number <= 4)),
  constraint players_waitlist_position_check
    check (waitlist_position is null or (waitlist_position >= 1 and waitlist_position <= 3)),
  constraint players_position_type_check
    check ( (slot_number is not null and waitlist_position is null)
         or (slot_number is null and waitlist_position is not null) )
);

create unique index if not exists players_session_slot_unique
  on players (session_id, slot_number) where slot_number is not null;
create unique index if not exists players_session_waitlist_unique
  on players (session_id, waitlist_position) where waitlist_position is not null;

alter table sessions enable row level security;
alter table players enable row level security;

-- Sessions: open to any logged-in user — creating and cancelling a whole
-- session doesn't require proving you created it (the group trusts each
-- other for that). The app itself gates all access behind login.
create policy "Public read sessions" on sessions for select using (true);
create policy "Public insert sessions" on sessions for insert with check (true);
create policy "Public delete sessions" on sessions for delete using (true);

-- Players: readable by anyone with the anon key (minus email, revoked
-- below), but there is deliberately NO general insert or delete policy.
-- Booking and cancelling only happen through the security-definer
-- functions below, which check auth.uid() themselves — that's what
-- guarantees only the account that booked a slot can cancel it, from any
-- device, as long as they log back in with the same email/password.
create policy "Public read players" on players for select using (true);
create policy "Authenticated users can insert own booking" on players
  for insert with check (auth.uid() = user_id);

revoke select (email) on players from anon, authenticated;

alter publication supabase_realtime add table sessions;
alter publication supabase_realtime add table players;

-- RPC functions -----------------------------------------------------------
-- join_slot / join_waitlist / leave_position pull the caller's identity
-- from auth.uid() — the browser's Supabase Auth session — rather than
-- trusting any client-supplied id. Only the `authenticated` Postgres role
-- may call them (see the explicit grants/revokes at the bottom).

create or replace function join_slot(p_session_id uuid, p_slot_number int) returns players
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_email text;
  v_row players;
begin
  if v_uid is null then raise exception 'You must be signed in to book a slot.'; end if;
  if p_slot_number is null or p_slot_number < 1 or p_slot_number > 4 then
    raise exception 'Invalid slot number';
  end if;

  select coalesce(nullif(trim(raw_user_meta_data->>'display_name'), ''), split_part(email,'@',1)), email
  into v_name, v_email
  from auth.users where id = v_uid;

  insert into players (session_id, slot_number, name, email, user_id)
  values (p_session_id, p_slot_number, v_name, v_email, v_uid)
  returning * into v_row;
  return v_row;
exception when unique_violation then
  raise exception 'That slot has already been taken.';
end;
$$;

create or replace function join_waitlist(p_session_id uuid) returns players
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_name text; v_email text; v_next int; v_row players;
begin
  if v_uid is null then raise exception 'You must be signed in to join the waitlist.'; end if;

  select coalesce(nullif(trim(raw_user_meta_data->>'display_name'), ''), split_part(email,'@',1)), email
  into v_name, v_email
  from auth.users where id = v_uid;

  select coalesce(max(waitlist_position), 0) + 1 into v_next
  from players where session_id = p_session_id and waitlist_position is not null;
  if v_next > 3 then raise exception 'The waitlist is full.'; end if;

  insert into players (session_id, waitlist_position, name, email, user_id)
  values (p_session_id, v_next, v_name, v_email, v_uid)
  returning * into v_row;
  return v_row;
exception when unique_violation then
  raise exception 'Waitlist position was just taken, please try again.';
end;
$$;

create or replace function leave_position(p_player_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row players; v_next_waitlist players;
begin
  if v_uid is null then raise exception 'You must be signed in to cancel a booking.'; end if;

  select * into v_row from players where id = p_player_id;
  if v_row.id is null then raise exception 'Booking not found.'; end if;
  if v_row.user_id is distinct from v_uid then
    raise exception 'Only the person who booked this slot can cancel it.';
  end if;

  delete from players where id = p_player_id;

  if v_row.slot_number is not null then
    select * into v_next_waitlist from players
    where session_id = v_row.session_id and waitlist_position = 1 limit 1;
    if v_next_waitlist.id is not null then
      update players set slot_number = v_row.slot_number, waitlist_position = null, reminder_sent_at = null
      where id = v_next_waitlist.id;
      update players set waitlist_position = waitlist_position - 1
      where session_id = v_row.session_id and waitlist_position is not null and waitlist_position > 1;
    end if;
  end if;
end;
$$;

-- Reminder functions: only ever called from the cron route using the
-- service role key (never from the browser), since they read raw emails.
create or replace function get_upcoming_reminders(p_target_date date)
returns table (
  player_id uuid, player_name text, player_email text,
  session_date date, session_time time, session_location text
)
language sql security definer set search_path = public as $$
  select p.id, p.name, p.email, s.date, s.time, s.location
  from players p join sessions s on s.id = p.session_id
  where p.slot_number is not null and p.email is not null and p.reminder_sent_at is null
    and s.date = p_target_date;
$$;

create or replace function mark_reminder_sent(p_player_id uuid) returns void
language sql security definer set search_path = public as $$
  update players set reminder_sent_at = now() where id = p_player_id;
$$;

revoke execute on function join_slot(uuid,int) from public;
revoke execute on function join_waitlist(uuid) from public;
revoke execute on function leave_position(uuid) from public;
grant execute on function join_slot(uuid,int) to authenticated;
grant execute on function join_waitlist(uuid) to authenticated;
grant execute on function leave_position(uuid) to authenticated;

revoke all on function get_upcoming_reminders(date) from public, anon, authenticated;
revoke all on function mark_reminder_sent(uuid) from public, anon, authenticated;

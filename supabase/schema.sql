-- Padel Roster schema (full, current state)
-- Reflects what's live on the project behind padel-roster.vercel.app.
-- Applied via direct migrations, not by running this file — kept here for
-- reference / disaster recovery on a fresh Supabase project.

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  time time not null,
  location text,
  price_per_player numeric(6,2),
  created_by uuid references auth.users(id) on delete set null,
  created_by_name text,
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
    check (waitlist_position is null or (waitlist_position >= 1 and waitlist_position <= 4)),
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

create policy "Public read sessions" on sessions for select using (true);
create policy "Public insert sessions" on sessions for insert with check (true);
create policy "Public delete sessions" on sessions for delete using (true);

create policy "Public read players" on players for select using (true);
create policy "Authenticated users can insert own booking" on players
  for insert with check (auth.uid() = user_id);

revoke select (email) on players from anon, authenticated;

alter publication supabase_realtime add table sessions;
alter publication supabase_realtime add table players;

-- Auto-stamp "who booked this session" using the caller's Supabase Auth
-- identity. Requires sessions to be inserted from an authenticated client
-- (the app does this directly from the browser, not via a server route).
create or replace function set_session_creator() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is null then
    new.created_by := auth.uid();
  end if;
  if new.created_by_name is null and new.created_by is not null then
    select coalesce(nullif(trim(raw_user_meta_data->>'display_name'), ''), split_part(email,'@',1))
    into new.created_by_name
    from auth.users where id = new.created_by;
  end if;
  return new;
end;
$$;

drop trigger if exists set_session_creator_trigger on sessions;
create trigger set_session_creator_trigger
before insert on sessions
for each row execute function set_session_creator();

revoke all on function set_session_creator() from public, anon, authenticated;

-- Booking functions ---------------------------------------------------------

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
  if v_next > 4 then raise exception 'The waitlist is full.'; end if;

  insert into players (session_id, waitlist_position, name, email, user_id)
  values (p_session_id, v_next, v_name, v_email, v_uid)
  returning * into v_row;
  return v_row;
exception when unique_violation then
  raise exception 'Waitlist position was just taken, please try again.';
end;
$$;

-- Cancelling a booking no longer auto-promotes anyone — that's now the
-- separate, manual promote_from_waitlist() action below.
create or replace function leave_position(p_player_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row players;
begin
  if v_uid is null then raise exception 'You must be signed in to cancel a booking.'; end if;

  select * into v_row from players where id = p_player_id;
  if v_row.id is null then raise exception 'Booking not found.'; end if;
  if v_row.user_id is distinct from v_uid then
    raise exception 'Only the person who booked this slot can cancel it.';
  end if;

  delete from players where id = p_player_id;
end;
$$;

-- Any signed-in member can trigger this — moves the first waitlisted person
-- into the lowest-numbered open slot.
create or replace function promote_from_waitlist(p_session_id uuid) returns players
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_open_slot int;
  v_waitlisted players;
  v_row players;
begin
  if v_uid is null then raise exception 'You must be signed in to do that.'; end if;

  select min(s) into v_open_slot
  from generate_series(1,4) s
  where s not in (select slot_number from players where session_id = p_session_id and slot_number is not null);

  if v_open_slot is null then raise exception 'This session is already full.'; end if;

  select * into v_waitlisted from players
  where session_id = p_session_id and waitlist_position = 1 limit 1;

  if v_waitlisted.id is null then raise exception 'There is no one on the waitlist.'; end if;

  update players
  set slot_number = v_open_slot, waitlist_position = null, reminder_sent_at = null
  where id = v_waitlisted.id
  returning * into v_row;

  update players set waitlist_position = waitlist_position - 1
  where session_id = p_session_id and waitlist_position is not null and waitlist_position > 1;

  return v_row;
end;
$$;

-- Reminder functions: only ever called from server routes using the service
-- role key (never from the browser), since they read raw emails.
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
revoke all on function promote_from_waitlist(uuid) from public, anon;
grant execute on function join_slot(uuid,int) to authenticated;
grant execute on function join_waitlist(uuid) to authenticated;
grant execute on function leave_position(uuid) to authenticated;
grant execute on function promote_from_waitlist(uuid) to authenticated;

revoke all on function get_upcoming_reminders(date) from public, anon, authenticated;
revoke all on function mark_reminder_sent(uuid) from public, anon, authenticated;

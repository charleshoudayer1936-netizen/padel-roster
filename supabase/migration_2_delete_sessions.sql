-- Run this in Supabase SQL Editor if you already ran the original schema.sql.
-- It adds the missing policy that lets anyone cancel/delete a whole session
-- (players in that session are removed automatically via ON DELETE CASCADE).

create policy "Public delete sessions" on sessions
  for delete using (true);

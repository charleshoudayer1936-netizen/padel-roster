import { createClient } from "@supabase/supabase-js";

// Server-only client using the service role key. This bypasses RLS entirely,
// so it must never be imported into any client-side ("use client") file and
// the key must never be exposed as a NEXT_PUBLIC_* env var. It's only used
// by the cron reminder route, which needs to read player emails that are
// deliberately locked away from the anon/authenticated roles.
export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, { auth: { persistSession: false } });
}

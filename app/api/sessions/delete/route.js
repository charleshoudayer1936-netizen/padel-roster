import { NextResponse } from "next/server";
import { supabase } from "../../../../lib/supabaseClient";

export async function POST(request) {
  const body = await request.json();
  const { sessionId } = body;

  if (!sessionId) {
    return NextResponse.json({ error: "sessionId is required." }, { status: 400 });
  }

  // Players in this session are removed automatically via ON DELETE CASCADE.
  // Cancelling a whole session stays open to anyone, unlike cancelling a
  // single booking (which requires the owner token).
  const { error } = await supabase.from("sessions").delete().eq("id", sessionId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

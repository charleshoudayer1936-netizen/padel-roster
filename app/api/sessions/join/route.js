import { NextResponse } from "next/server";
import { supabase } from "../../../../lib/supabaseClient";

export async function POST(request) {
  const body = await request.json();
  const { sessionId, slotNumber, name } = body;

  if (!sessionId || !slotNumber || !name || !name.trim()) {
    return NextResponse.json(
      { error: "sessionId, slotNumber, and name are required." },
      { status: 400 }
    );
  }

  // Guard against races / already-taken slots.
  const { data: existing } = await supabase
    .from("players")
    .select("id")
    .eq("session_id", sessionId)
    .eq("slot_number", slotNumber)
    .maybeSingle();

  if (existing) {
    return NextResponse.json(
      { error: "That slot has already been taken." },
      { status: 409 }
    );
  }

  const { data, error } = await supabase
    .from("players")
    .insert({
      session_id: sessionId,
      slot_number: slotNumber,
      name: name.trim().slice(0, 40),
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ player: data });
}

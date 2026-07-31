import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabaseClient";

export async function GET() {
  const { data: sessions, error: sessionsError } = await supabase
    .from("sessions")
    .select("*")
    .order("date", { ascending: true })
    .order("time", { ascending: true });

  if (sessionsError) {
    return NextResponse.json({ error: sessionsError.message }, { status: 500 });
  }

  // Note: email is intentionally not selected here — it's only used
  // server-side (for reminders) and shouldn't be exposed to every visitor.
  const { data: players, error: playersError } = await supabase
    .from("players")
    .select("id, session_id, slot_number, waitlist_position, name, user_id");

  if (playersError) {
    return NextResponse.json({ error: playersError.message }, { status: 500 });
  }

  const withPlayers = sessions.map((s) => {
    const sessionPlayers = players.filter((p) => p.session_id === s.id);
    return {
      ...s,
      players: sessionPlayers.filter((p) => p.slot_number !== null),
      waitlist: sessionPlayers
        .filter((p) => p.waitlist_position !== null)
        .sort((a, b) => a.waitlist_position - b.waitlist_position),
    };
  });

  return NextResponse.json({ sessions: withPlayers });
}

export async function POST(request) {
  const body = await request.json();
  const { date, time, location } = body;

  if (!date || !time) {
    return NextResponse.json(
      { error: "Date and time are required." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("sessions")
    .insert({ date, time, location: location || null })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ session: { ...data, players: [], waitlist: [] } });
}

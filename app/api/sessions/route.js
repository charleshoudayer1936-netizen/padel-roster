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

  const { data: players, error: playersError } = await supabase
    .from("players")
    .select("*");

  if (playersError) {
    return NextResponse.json({ error: playersError.message }, { status: 500 });
  }

  const withPlayers = sessions.map((s) => ({
    ...s,
    players: players.filter((p) => p.session_id === s.id),
  }));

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

  return NextResponse.json({ session: { ...data, players: [] } });
}

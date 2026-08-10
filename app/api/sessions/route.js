import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabaseClient";

export async function GET() {
  const { data: sessions, error: sessionsError } = await supabase
    .from("sessions")
    .select("id, date, time, location, price_per_player, created_by, created_by_name")
    .order("date", { ascending: true })
    .order("time", { ascending: true });

  if (sessionsError) {
    return NextResponse.json({ error: sessionsError.message }, { status: 500 });
  }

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
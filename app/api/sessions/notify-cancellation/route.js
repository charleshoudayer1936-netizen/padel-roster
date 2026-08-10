import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { getResendClient, getFromAddress } from "../../../../lib/resend";

function formatDate(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function formatTime(timeStr) {
  const [h, m] = timeStr.split(":");
  const d = new Date();
  d.setHours(Number(h), Number(m));
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export async function POST(request) {
  const body = await request.json();
  const { sessionId, cancelledName } = body;

  if (!sessionId) {
    return NextResponse.json({ error: "sessionId is required." }, { status: 400 });
  }

  const resend = getResendClient();
  const supabaseAdmin = getSupabaseAdmin();

  if (!resend || !supabaseAdmin) {
    return NextResponse.json({ skipped: true });
  }

  const { data: session, error: sessionError } = await supabaseAdmin
    .from("sessions")
    .select("date, time, location")
    .eq("id", sessionId)
    .single();

  if (sessionError || !session) {
    return NextResponse.json({ skipped: true });
  }

  const { data: remainingPlayers, error: playersError } = await supabaseAdmin
    .from("players")
    .select("name, email")
    .eq("session_id", sessionId)
    .not("slot_number", "is", null);

  if (playersError) {
    return NextResponse.json({ error: playersError.message }, { status: 500 });
  }

  const who = cancelledName ? `${cancelledName} ` : "Someone ";
  const results = [];
  for (const p of remainingPlayers || []) {
    if (!p.email) continue;
    try {
      await resend.emails.send({
        from: getFromAddress(),
        to: p.email,
        subject: `A spot opened up — padel ${formatDate(session.date)}`,
        text: `Hi ${p.name},\n\n${who}just cancelled their spot for padel on ${formatDate(
          session.date
        )} at ${formatTime(session.time)}${session.location ? ` at ${session.location}` : ""}.\n\nIf there's someone on the waitlist, anyone can tap "Add from waitlist" in the app to bring them in — or if the waitlist's empty, grab the spot for a friend.\n\nSee you on the court!`,
      });
      results.push({ email: p.email, sent: true });
    } catch (e) {
      results.push({ email: p.email, sent: false, error: String(e) });
    }
  }

  return NextResponse.json({ count: results.length, results });
}

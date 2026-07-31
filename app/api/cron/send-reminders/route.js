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

function tomorrowDateString() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export async function GET(request) {
  // Vercel Cron sends this header automatically when CRON_SECRET is set as
  // an env var — this stops anyone else from triggering mass emails by
  // hitting the URL directly.
  const authHeader = request.headers.get("authorization");
  if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const resend = getResendClient();
  if (!resend) {
    return NextResponse.json(
      { error: "RESEND_API_KEY is not configured yet — no reminders sent." },
      { status: 200 }
    );
  }

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is not configured yet — no reminders sent." },
      { status: 200 }
    );
  }

  const targetDate = tomorrowDateString();

  const { data: reminders, error } = await supabaseAdmin.rpc("get_upcoming_reminders", {
    p_target_date: targetDate,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const results = [];
  for (const r of reminders || []) {
    try {
      await resend.emails.send({
        from: getFromAddress(),
        to: r.player_email,
        subject: `Reminder: padel tomorrow at ${formatTime(r.session_time)}`,
        text: `Hi ${r.player_name},\n\nJust a reminder that you're booked in for padel tomorrow, ${formatDate(
          r.session_date
        )} at ${formatTime(r.session_time)}${r.session_location ? ` at ${r.session_location}` : ""}.\n\nSee you on the court!`,
      });
      await supabaseAdmin.rpc("mark_reminder_sent", { p_player_id: r.player_id });
      results.push({ player_id: r.player_id, sent: true });
    } catch (e) {
      results.push({ player_id: r.player_id, sent: false, error: String(e) });
    }
  }

  return NextResponse.json({ targetDate, count: results.length, results });
}

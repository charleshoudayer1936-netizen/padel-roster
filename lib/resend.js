import { Resend } from "resend";

let client = null;

export function getResendClient() {
  if (!process.env.RESEND_API_KEY) return null;
  if (!client) client = new Resend(process.env.RESEND_API_KEY);
  return client;
}

export function getFromAddress() {
  return process.env.REMINDER_FROM_EMAIL || "Padel Roster <onboarding@resend.dev>";
}

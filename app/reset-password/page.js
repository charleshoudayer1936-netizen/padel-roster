"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false); // true once a recovery session is confirmed
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    // The reset link lands here with recovery tokens in the URL; the
    // Supabase client picks those up automatically and fires this event
    // once it has a valid (temporary) session to update the password with.
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });

    // Cover the case where the session was already established by the time
    // this component mounted (e.g. fast page load).
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setDone(true);
      setTimeout(() => router.replace("/"), 1500);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto mt-10 max-w-sm rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200">
      <h1 className="mb-1 text-xl font-bold text-courtDark">🎾 Padel Roster</h1>

      {done ? (
        <p className="text-sm text-court">Password updated — taking you back in…</p>
      ) : !ready ? (
        <p className="text-sm text-gray-500">
          Confirming your reset link… if this doesn't change in a few seconds, the link may have
          expired — request a new one from the log in screen.
        </p>
      ) : (
        <>
          <p className="mb-5 text-sm text-gray-500">Choose a new password.</p>
          <form onSubmit={submit} className="space-y-3">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="New password"
              minLength={6}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Confirm new password"
              minLength={6}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              required
            />

            {error && <p className="text-sm text-red-600">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-court py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {submitting ? "…" : "Update password"}
            </button>
          </form>
        </>
      )}
    </div>
  );
}

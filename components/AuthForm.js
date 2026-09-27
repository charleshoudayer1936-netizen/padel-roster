"use client";

import { useState } from "react";
import { supabase } from "../lib/supabaseClient";

export default function AuthForm() {
  const [mode, setMode] = useState("login"); // "login" | "signup" | "forgot"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      if (mode === "signup") {
        if (!name.trim()) throw new Error("Please enter your name.");
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: name.trim() } },
        });
        if (error) throw error;

        if (data.session) {
          // Email confirmation is off for this project — signed in immediately.
        } else {
          setNotice(
            "Account created! Check your email for a confirmation link, then log in below."
          );
          setMode("login");
        }
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice("If that email has an account, a reset link is on its way — check your inbox.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto mt-10 max-w-sm rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200">
      <h1 className="mb-1 text-xl font-bold text-courtDark">🎾 Padel Roster</h1>
      <p className="mb-5 text-sm text-gray-500">
        {mode === "signup"
          ? "Create an account to book sessions."
          : mode === "forgot"
          ? "Enter your email and we'll send you a reset link."
          : "Log in to see and book sessions."}
      </p>

      <form onSubmit={submit} className="space-y-3">
        {mode === "signup" && (
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            maxLength={40}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            required
          />
        )}
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          required
        />
        {mode !== "forgot" && (
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            minLength={6}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            required
          />
        )}

        {mode === "login" && (
          <button
            type="button"
            onClick={() => {
              setMode("forgot");
              setError(null);
              setNotice(null);
            }}
            className="text-sm text-gray-500 underline"
          >
            Forgot password?
          </button>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}
        {notice && <p className="text-sm text-court">{notice}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-court py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {submitting
            ? "…"
            : mode === "signup"
            ? "Create account"
            : mode === "forgot"
            ? "Send reset link"
            : "Log in"}
        </button>
      </form>

      {mode === "forgot" ? (
        <button
          onClick={() => {
            setMode("login");
            setError(null);
            setNotice(null);
          }}
          className="mt-4 w-full text-center text-sm text-gray-500 underline"
        >
          Back to log in
        </button>
      ) : (
        <button
          onClick={() => {
            setMode(mode === "signup" ? "login" : "signup");
            setError(null);
            setNotice(null);
          }}
          className="mt-4 w-full text-center text-sm text-gray-500 underline"
        >
          {mode === "signup" ? "Already have an account? Log in" : "New here? Create an account"}
        </button>
      )}
    </div>
  );
}

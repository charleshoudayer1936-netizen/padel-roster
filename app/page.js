"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import SessionCard from "../components/SessionCard";
import AddSessionModal from "../components/AddSessionModal";
import AuthGate from "../components/AuthGate";

function isPast(session) {
  const sessionDateTime = new Date(`${session.date}T${session.time}`);
  return sessionDateTime.getTime() < Date.now();
}

function Roster({ user, signOut }) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [view, setView] = useState("upcoming"); // "upcoming" | "past"

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/sessions", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load sessions");
      setSessions(data.sessions);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filteredSessions = useMemo(() => {
    return sessions
      .filter((s) => (view === "past" ? isPast(s) : !isPast(s)))
      .sort((a, b) => {
        const aTime = new Date(`${a.date}T${a.time}`).getTime();
        const bTime = new Date(`${b.date}T${b.time}`).getTime();
        return view === "past" ? bTime - aTime : aTime - bTime;
      });
  }, [sessions, view]);

  const displayName = user.user_metadata?.display_name || user.email;

  return (
    <main>
      <header className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-courtDark">
            🎾 Padel Roster
          </h1>
          <p className="text-sm text-gray-500">Hi {displayName}!</p>
        </div>
        <button onClick={signOut} className="text-sm text-gray-400 underline">
          Log out
        </button>
      </header>

      <div className="mb-4 inline-flex rounded-full bg-gray-100 p-1">
        <button
          onClick={() => setView("upcoming")}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
            view === "upcoming" ? "bg-white text-courtDark shadow-sm" : "text-gray-500"
          }`}
        >
          Upcoming
        </button>
        <button
          onClick={() => setView("past")}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
            view === "past" ? "bg-white text-courtDark shadow-sm" : "text-gray-500"
          }`}
        >
          Past
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading sessions…</p>
      ) : filteredSessions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-gray-500">
          {view === "past"
            ? "No past sessions yet."
            : "No upcoming sessions yet. Be the first to add one!"}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSessions.map((session) => (
            <SessionCard key={session.id} session={session} currentUserId={user.id} onChange={load} />
          ))}
        </div>
      )}

      {view === "upcoming" && (
        <button
          onClick={() => setShowAdd(true)}
          className="fixed bottom-6 left-1/2 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 rounded-xl bg-court px-4 py-3 font-semibold text-white shadow-lg shadow-court/30 active:scale-[0.99]"
        >
          + Add session
        </button>
      )}

      {showAdd && (
        <AddSessionModal
          onClose={() => setShowAdd(false)}
          onCreated={() => {
            setShowAdd(false);
            load();
          }}
        />
      )}
    </main>
  );
}

export default function HomePage() {
  return <AuthGate>{({ user, signOut }) => <Roster user={user} signOut={signOut} />}</AuthGate>;
}

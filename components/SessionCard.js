"use client";

import { useState } from "react";

function formatDate(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatTime(timeStr) {
  const [h, m] = timeStr.split(":");
  const d = new Date();
  d.setHours(Number(h), Number(m));
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export default function SessionCard({ session, onChange }) {
  const [busySlot, setBusySlot] = useState(null);
  const [nameDraft, setNameDraft] = useState("");
  const [activeSlot, setActiveSlot] = useState(null);
  const [error, setError] = useState(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const slots = [1, 2, 3, 4].map((slotNumber) => {
    const player = session.players.find((p) => p.slot_number === slotNumber);
    return { slotNumber, player };
  });

  const filledCount = session.players.length;
  const isFull = filledCount >= 4;

  async function join(slotNumber) {
    if (!nameDraft.trim()) return;
    setBusySlot(slotNumber);
    setError(null);
    try {
      const res = await fetch("/api/sessions/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id, slotNumber, name: nameDraft }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not join.");
      setNameDraft("");
      setActiveSlot(null);
      onChange();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusySlot(null);
    }
  }

  async function leave(playerId, slotNumber) {
    setBusySlot(slotNumber);
    setError(null);
    try {
      const res = await fetch("/api/sessions/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not leave.");
      onChange();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusySlot(null);
    }
  }

  async function cancelSession() {
    setCancelling(true);
    setError(null);
    try {
      const res = await fetch("/api/sessions/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not cancel session.");
      onChange();
    } catch (e) {
      setError(e.message);
      setCancelling(false);
      setConfirmingCancel(false);
    }
  }

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <p className="text-base font-semibold">{formatDate(session.date)}</p>
          <p className="text-sm text-gray-500">
            {formatTime(session.time)}
            {session.location ? ` · ${session.location}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
              isFull ? "bg-court/10 text-courtDark" : "bg-gray-100 text-gray-600"
            }`}
          >
            {isFull ? "Full" : `${filledCount}/4`}
          </span>
          <button
            onClick={() => setConfirmingCancel(true)}
            className="rounded-full p-1 text-gray-300 hover:bg-red-50 hover:text-red-500"
            title="Cancel session"
            aria-label="Cancel session"
          >
            ✕
          </button>
        </div>
      </div>

      {error && <p className="mb-2 text-xs text-red-600">{error}</p>}

      {confirmingCancel ? (
        <div className="mb-3 rounded-lg bg-red-50 p-3 text-sm">
          <p className="mb-2 text-red-700">
            Cancel this session? Everyone currently signed up will be removed.
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setConfirmingCancel(false)}
              disabled={cancelling}
              className="flex-1 rounded-lg border border-gray-300 py-1.5 text-sm font-medium text-gray-700"
            >
              Keep session
            </button>
            <button
              onClick={cancelSession}
              disabled={cancelling}
              className="flex-1 rounded-lg bg-red-600 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {cancelling ? "Cancelling…" : "Yes, cancel"}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {slots.map(({ slotNumber, player }) => {
            const isBusy = busySlot === slotNumber;
            if (player) {
              return (
                <button
                  key={slotNumber}
                  disabled={isBusy}
                  onClick={() => leave(player.id, slotNumber)}
                  className="truncate rounded-lg bg-court px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                  title="Tap to remove yourself"
                >
                  {isBusy ? "…" : player.name}
                </button>
              );
            }

            if (activeSlot === slotNumber) {
              return (
                <form
                  key={slotNumber}
                  onSubmit={(e) => {
                    e.preventDefault();
                    join(slotNumber);
                  }}
                  className="col-span-1 flex gap-1"
                >
                  <input
                    autoFocus
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Your name"
                    maxLength={40}
                    className="w-full min-w-0 rounded-lg border border-gray-300 px-2 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="shrink-0 rounded-lg bg-court px-2 py-2 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {isBusy ? "…" : "Join"}
                  </button>
                </form>
              );
            }

            return (
              <button
                key={slotNumber}
                onClick={() => {
                  setActiveSlot(slotNumber);
                  setNameDraft("");
                  setError(null);
                }}
                className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-sm text-gray-400 hover:border-court hover:text-court"
              >
                Empty slot
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { supabase } from "../lib/supabaseClient";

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

function formatPrice(price) {
  const n = Number(price);
  return `£${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)}pp`;
}

export default function SessionCard({ session, currentUserId, onChange }) {
  const [busyKey, setBusyKey] = useState(null);
  const [error, setError] = useState(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const slots = [1, 2, 3, 4].map((slotNumber) => {
    const player = session.players.find((p) => p.slot_number === slotNumber);
    return { slotNumber, player };
  });
  const waitlist = [1, 2, 3, 4].map((position) => {
    const player = session.waitlist.find((p) => p.waitlist_position === position);
    return { position, player };
  });

  const filledCount = session.players.length;
  const isFull = filledCount >= 4;
  const firstWaitlisted = session.waitlist.find((p) => p.waitlist_position === 1);
  const hasOpenSlot = filledCount < 4;

  function notifyCancellation(cancelledName) {
    fetch("/api/sessions/notify-cancellation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: session.id, cancelledName }),
    }).catch(() => {});
  }

  async function joinSlot(slotNumber) {
    const key = `slot-${slotNumber}`;
    setBusyKey(key);
    setError(null);
    const { error } = await supabase.rpc("join_slot", {
      p_session_id: session.id,
      p_slot_number: slotNumber,
    });
    if (error) setError(error.message);
    else onChange();
    setBusyKey(null);
  }

  async function joinWaitlist() {
    setBusyKey("waitlist-join");
    setError(null);
    const { error } = await supabase.rpc("join_waitlist", { p_session_id: session.id });
    if (error) setError(error.message);
    else onChange();
    setBusyKey(null);
  }

  async function leave(player, key) {
    setBusyKey(key);
    setError(null);
    const { error } = await supabase.rpc("leave_position", { p_player_id: player.id });
    if (error) {
      setError(error.message);
    } else {
      notifyCancellation(player.name);
      onChange();
    }
    setBusyKey(null);
  }

  async function promoteFromWaitlist() {
    setBusyKey("promote");
    setError(null);
    const { error } = await supabase.rpc("promote_from_waitlist", { p_session_id: session.id });
    if (error) setError(error.message);
    else onChange();
    setBusyKey(null);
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

  function renderPlayerChip(player, key) {
    const isMine = player.user_id === currentUserId;
    const isBusy = busyKey === key;
    return (
      <button
        key={key}
        disabled={isBusy || !isMine}
        onClick={() => isMine && leave(player, key)}
        title={isMine ? "Tap to cancel your booking" : `${player.name} — only they can cancel this`}
        className={`flex items-center justify-center gap-1 truncate rounded-lg px-3 py-2 text-sm font-medium text-white disabled:opacity-90 ${
          isMine ? "bg-court" : "bg-gray-400"
        }`}
      >
        {isBusy ? "…" : player.name}
        {!isMine && <span className="text-xs">🔒</span>}
      </button>
    );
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
          <p className="mt-0.5 text-xs text-gray-400">
            {session.created_by_name && <>Booked by {session.created_by_name}</>}
            {session.created_by_name && session.price_per_player != null && " · "}
            {session.price_per_player != null && formatPrice(session.price_per_player)}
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
        <>
          {hasOpenSlot && firstWaitlisted && (
            <div className="mb-3 flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-sm">
              <span className="text-amber-800">
                🎾 <strong>{firstWaitlisted.name}</strong> is next on the waitlist
              </span>
              <button
                onClick={promoteFromWaitlist}
                disabled={busyKey === "promote"}
                className="rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-60"
              >
                {busyKey === "promote" ? "…" : "Add them in"}
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {slots.map(({ slotNumber, player }) => {
              const key = `slot-${slotNumber}`;
              const isBusy = busyKey === key;

              if (player) return renderPlayerChip(player, key);

              return (
                <button
                  key={key}
                  disabled={isBusy}
                  onClick={() => joinSlot(slotNumber)}
                  className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-sm text-gray-400 hover:border-court hover:text-court disabled:opacity-60"
                >
                  {isBusy ? "…" : "Join"}
                </button>
              );
            })}
          </div>

          {isFull && (
            <div className="mt-3 border-t border-gray-100 pt-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                Waitlist
              </p>
              <div className="grid grid-cols-2 gap-2">
                {waitlist.map(({ position, player }) => {
                  const key = `waitlist-${position}`;
                  const isBusy = busyKey === key;

                  if (player) return renderPlayerChip(player, key);

                  const isNextOpen =
                    !player && waitlist.slice(0, position - 1).every((w) => w.player);

                  return (
                    <button
                      key={key}
                      disabled={!isNextOpen || busyKey === "waitlist-join"}
                      onClick={() => isNextOpen && joinWaitlist()}
                      className={`rounded-lg border border-dashed px-3 py-2 text-sm ${
                        isNextOpen
                          ? "border-gray-300 text-gray-400 hover:border-court hover:text-court"
                          : "border-gray-100 text-gray-200"
                      }`}
                    >
                      {isNextOpen && busyKey === "waitlist-join" ? "…" : "Join waitlist"}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

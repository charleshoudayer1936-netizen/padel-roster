"use client";

import { useState } from "react";
import { supabase } from "../lib/supabaseClient";

const COURT_OPTIONS = ["Court 1", "Court 2", "Court 3", "Court 4", "Court 5"];

export default function AddSessionModal({ onClose, onCreated }) {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [location, setLocation] = useState("");
  const [price, setPrice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    if (!date || !time) {
      setError("Date and time are required.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { error } = await supabase.from("sessions").insert({
        date,
        time,
        location: location || null,
        price_per_player: price ? Number(price) : null,
      });
      if (error) throw error;
      onCreated();
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-10 flex items-end justify-center bg-black/40 sm:items-center">
      <div className="w-full max-w-md rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <h2 className="mb-4 text-lg font-semibold">Add session</h2>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Date
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Time
            </label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Court
            </label>
            <select
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 bg-white"
              required
            >
              <option value="" disabled>
                Select a court
              </option>
              {COURT_OPTIONS.map((court) => (
                <option key={court} value={court}>
                  {court}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Price per player <span className="text-gray-400">(optional)</span>
            </label>
            <div className="flex items-center gap-2">
              <span className="text-gray-500">£</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="8.00"
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </div>
            <p className="mt-1 text-xs text-gray-400">
              Shown to players so they know how much to pay you.
            </p>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-gray-300 py-2 font-medium text-gray-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 rounded-lg bg-court py-2 font-semibold text-white disabled:opacity-60"
            >
              {submitting ? "Creating…" : "Create"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

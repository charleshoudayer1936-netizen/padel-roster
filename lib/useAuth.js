"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

// Small hook that tracks the current Supabase Auth session. Because the
// Supabase JS client persists sessions in localStorage and auto-refreshes
// them, logging in once on a device keeps you logged in there — and logging
// in with the same email/password on a different device gives that device
// the same identity, which is what lets you cancel your own bookings from
// anywhere.
export function useAuth() {
  const [user, setUser] = useState(undefined); // undefined = still loading

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  return {
    user,
    loading: user === undefined,
    signOut: () => supabase.auth.signOut(),
  };
}

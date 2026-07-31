"use client";

import { useAuth } from "../lib/useAuth";
import AuthForm from "./AuthForm";

export default function AuthGate({ children }) {
  const { user, loading, signOut } = useAuth();

  if (loading) {
    return <p className="mt-10 text-center text-sm text-gray-500">Loading…</p>;
  }

  if (!user) {
    return <AuthForm />;
  }

  return children({ user, signOut });
}

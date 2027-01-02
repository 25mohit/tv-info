"use client";

import { useState } from "react";

import { useAuthState } from "@/components/auth/auth-state-provider";
import { signOut } from "@/lib/auth-client";

export function useAccountSignOut() {
  const { markAnonymous } = useAuthState();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError(null);
    try {
      const result = await signOut();
      if (result.error) throw new Error("Sign-out failed");
    } catch {
      setSignOutError("Could not sign out. Your session may still be active. Please try again.");
      setSigningOut(false);
      return;
    }
    markAnonymous();
    // A hard replacement clears the client router cache and all in-memory
    // admin data, while also removing /admin from browser history.
    window.location.replace("/");
  }

  return { signingOut, signOutError, handleSignOut };
}

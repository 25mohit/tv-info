"use client";

import { useState } from "react";

import { useAuthState } from "@/components/auth/auth-state-provider";
import { signOut } from "@/lib/auth-client";

export function useAccountSignOut() {
  const { markAnonymous } = useAuthState();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const result = await signOut();
      if (result.error) {
        setSigningOut(false);
        return;
      }
    } catch {
      setSigningOut(false);
      return;
    }
    markAnonymous();
    // A hard replacement clears the client router cache and all in-memory
    // admin data, while also removing /admin from browser history.
    window.location.replace("/");
  }

  return { signingOut, handleSignOut };
}

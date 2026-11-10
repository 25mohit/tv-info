"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useSession as useBetterSession } from "@/lib/auth-client";
import {
  AUTH_STATE_HINT_KEY,
  clearAuthStateHint,
  hasActiveAuthenticationHint,
  hasFreshAnonymousHint,
  writeAuthStateHint,
} from "@/lib/auth-state-hint";

type Session = ReturnType<typeof useBetterSession>["data"];
type AuthStatus = "hydrating" | "checking" | "anonymous" | "authenticated" | "unverified";

type AuthState = {
  data: Session;
  isPending: boolean;
  isConfirmedAnonymous: boolean;
  status: AuthStatus;
  markAnonymous: () => void;
  markAuthenticated: () => void;
  markAwaitingVerification: () => void;
  finishAuthAttempt: () => void;
  markUnknown: () => void;
};

const AuthStateContext = createContext<AuthState | null>(null);

function SessionVerifier({
  revision,
  onResult,
}: {
  revision: number;
  onResult: (session: Session, verified: boolean) => void;
}) {
  const { data, error, isPending, isRefetching } = useBetterSession();
  const verificationStarted = useRef(false);

  useEffect(() => {
    if (isPending || isRefetching) {
      verificationStarted.current = true;
      return;
    }
    // Better Auth keeps its atom between subscribers. On remount, ignore its
    // stale settled value until onMount has started this verifier's new GET.
    if (!verificationStarted.current) return;
    onResult(data, !error);
  }, [data, error, isPending, isRefetching, onResult, revision]);

  return null;
}

export function AuthStateProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("hydrating");
  const [session, setSession] = useState<Session>(null);
  const [revision, setRevision] = useState(0);

  const requireVerification = useCallback(() => {
    // Keep a short-lived marker across OAuth/2FA navigations. It never skips
    // verification; it only prevents another tab's pre-login null result from
    // replacing the callback's required session check with an anonymous hint.
    writeAuthStateHint(window.localStorage, "authenticating");
    setStatus("checking");
    setSession(null);
    setRevision((value) => value + 1);
  }, []);

  const finishAuthAttempt = useCallback(() => {
    clearAuthStateHint(window.localStorage);
    setStatus("checking");
    setSession(null);
    setRevision((value) => value + 1);
  }, []);

  const markAnonymous = useCallback(() => {
    writeAuthStateHint(window.localStorage, "anonymous");
    setSession(null);
    setStatus("anonymous");
  }, []);

  const markAuthenticated = useCallback(() => {
    // This marker never grants access or skips verification. It tells other
    // tabs to re-check their HttpOnly-cookie-backed Better Auth session.
    writeAuthStateHint(window.localStorage, "authenticated");
    setSession(null);
    setStatus("checking");
    setRevision((value) => value + 1);
  }, []);

  const markAwaitingVerification = useCallback(() => {
    // Better Auth auto-signs in after a valid email verification callback.
    // Until its one-hour token window closes, full page loads must verify.
    writeAuthStateHint(window.localStorage, "awaiting-verification");
    setSession(null);
    setStatus("unverified");
  }, []);

  useEffect(() => {
    if (hasFreshAnonymousHint(window.localStorage)) {
      setStatus("anonymous");
    } else {
      setStatus("checking");
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== AUTH_STATE_HINT_KEY) return;
      if (hasFreshAnonymousHint(window.localStorage)) {
        setSession(null);
        setStatus("anonymous");
        return;
      }
      setSession(null);
      setStatus("checking");
      setRevision((value) => value + 1);
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const handleSessionResult = useCallback((result: Session, verified: boolean) => {
    if (!verified) {
      // A network/server error is not proof of anonymity. Keep the verifier
      // mounted and do not persist a hint that could mask a signed-in user.
      clearAuthStateHint(window.localStorage);
      setSession(null);
      setStatus("unverified");
      return;
    }
    if (result) {
      if (hasActiveAuthenticationHint(window.localStorage)) {
        // OAuth returns through a full-page redirect, so this successful
        // cookie-backed check is the first client code able to notify tabs.
        writeAuthStateHint(window.localStorage, "authenticated");
      }
      setSession(result);
      setStatus("authenticated");
      return;
    }
    if (hasActiveAuthenticationHint(window.localStorage)) {
      setSession(null);
      setStatus("unverified");
      return;
    }
    writeAuthStateHint(window.localStorage, "anonymous");
    setSession(null);
    setStatus("anonymous");
  }, []);

  const value = useMemo<AuthState>(() => ({
    data: session,
    isPending: status === "hydrating" || status === "checking",
    isConfirmedAnonymous: status === "anonymous",
    status,
    markAnonymous,
    markAuthenticated,
    markAwaitingVerification,
    finishAuthAttempt,
    markUnknown: requireVerification,
  }), [finishAuthAttempt, markAnonymous, markAuthenticated, markAwaitingVerification, requireVerification, session, status]);

  return (
    <AuthStateContext.Provider value={value}>
      {(status === "checking" || status === "authenticated" || status === "unverified") ? (
        <SessionVerifier key={revision} revision={revision} onResult={handleSessionResult} />
      ) : null}
      {children}
    </AuthStateContext.Provider>
  );
}

export function useAuthState() {
  const value = useContext(AuthStateContext);
  if (!value) throw new Error("useAuthState must be used within AuthStateProvider");
  return value;
}

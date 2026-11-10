export const AUTH_STATE_HINT_KEY = "tvinfo-auth-state-v1";
export const ANONYMOUS_HINT_MAX_AGE_MS = 24 * 60 * 60 * 1_000;
export const AUTHENTICATION_HINT_MAX_AGE_MS = 10 * 60 * 1_000;
export const EMAIL_VERIFICATION_HINT_MAX_AGE_MS = 60 * 60 * 1_000;

type AuthStateHint = {
  state: "anonymous" | "authenticated" | "authenticating" | "awaiting-verification";
  verifiedAt: number;
};

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function readHint(storage: StorageLike): AuthStateHint | null {
  try {
    const value = storage.getItem(AUTH_STATE_HINT_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<AuthStateHint>;
    if (
      (parsed.state !== "anonymous" &&
        parsed.state !== "authenticated" &&
        parsed.state !== "authenticating" &&
        parsed.state !== "awaiting-verification") ||
      typeof parsed.verifiedAt !== "number" ||
      !Number.isFinite(parsed.verifiedAt)
    ) {
      return null;
    }
    return parsed as AuthStateHint;
  } catch {
    return null;
  }
}

export function hasActiveAuthenticationHint(
  storage: StorageLike,
  now = Date.now(),
) {
  const hint = readHint(storage);
  return Boolean(
    (hint?.state === "authenticating" || hint?.state === "awaiting-verification") &&
      hint.verifiedAt <= now &&
      now - hint.verifiedAt <= (hint.state === "awaiting-verification"
        ? EMAIL_VERIFICATION_HINT_MAX_AGE_MS
        : AUTHENTICATION_HINT_MAX_AGE_MS),
  );
}

export function hasFreshAnonymousHint(
  storage: StorageLike,
  now = Date.now(),
) {
  const hint = readHint(storage);
  return Boolean(
    hint?.state === "anonymous" &&
      hint.verifiedAt <= now &&
      now - hint.verifiedAt <= ANONYMOUS_HINT_MAX_AGE_MS,
  );
}

export function writeAuthStateHint(
  storage: StorageLike,
  state: AuthStateHint["state"],
  now = Date.now(),
) {
  try {
    storage.setItem(
      AUTH_STATE_HINT_KEY,
      JSON.stringify({ state, verifiedAt: now } satisfies AuthStateHint),
    );
  } catch {
    // Storage can be unavailable in private browsing or constrained embeds.
    // The safe fallback is a normal server session check on the next load.
  }
}

export function clearAuthStateHint(storage: StorageLike) {
  try {
    storage.removeItem(AUTH_STATE_HINT_KEY);
  } catch {
    // See writeAuthStateHint: storage failure only forfeits the optimization.
  }
}

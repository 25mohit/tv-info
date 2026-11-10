import assert from "node:assert/strict";
import test from "node:test";

import {
  ANONYMOUS_HINT_MAX_AGE_MS,
  AUTHENTICATION_HINT_MAX_AGE_MS,
  AUTH_STATE_HINT_KEY,
  EMAIL_VERIFICATION_HINT_MAX_AGE_MS,
  clearAuthStateHint,
  hasActiveAuthenticationHint,
  hasFreshAnonymousHint,
  writeAuthStateHint,
} from "./auth-state-hint";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

test("only a fresh server-verified anonymous hint skips verification", () => {
  const storage = memoryStorage();
  const now = 10_000;
  assert.equal(hasFreshAnonymousHint(storage, now), false);
  writeAuthStateHint(storage, "anonymous", now);
  assert.equal(hasFreshAnonymousHint(storage, now + ANONYMOUS_HINT_MAX_AGE_MS), true);
  assert.equal(hasFreshAnonymousHint(storage, now + ANONYMOUS_HINT_MAX_AGE_MS + 1), false);
});

test("email verification remains verification-required for its token window", () => {
  const storage = memoryStorage();
  const now = 10_000;
  writeAuthStateHint(storage, "awaiting-verification", now);
  assert.equal(hasFreshAnonymousHint(storage, now), false);
  assert.equal(hasActiveAuthenticationHint(storage, now + EMAIL_VERIFICATION_HINT_MAX_AGE_MS), true);
  assert.equal(hasActiveAuthenticationHint(storage, now + EMAIL_VERIFICATION_HINT_MAX_AGE_MS + 1), false);
});

test("an authentication-in-progress hint is short lived and never anonymous", () => {
  const storage = memoryStorage();
  const now = 10_000;
  writeAuthStateHint(storage, "authenticating", now);
  assert.equal(hasFreshAnonymousHint(storage, now), false);
  assert.equal(hasActiveAuthenticationHint(storage, now + AUTHENTICATION_HINT_MAX_AGE_MS), true);
  assert.equal(hasActiveAuthenticationHint(storage, now + AUTHENTICATION_HINT_MAX_AGE_MS + 1), false);
});

test("authenticated, malformed and cleared hints never skip verification", () => {
  const storage = memoryStorage();
  writeAuthStateHint(storage, "authenticated", 10_000);
  assert.equal(hasFreshAnonymousHint(storage, 10_001), false);
  storage.setItem(AUTH_STATE_HINT_KEY, "not-json");
  assert.equal(hasFreshAnonymousHint(storage, 10_001), false);
  clearAuthStateHint(storage);
  assert.equal(hasFreshAnonymousHint(storage, 10_001), false);
});

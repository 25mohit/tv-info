import assert from "node:assert/strict";
import Module from "node:module";
import test from "node:test";
import { JSDOM } from "jsdom";
import React, { act } from "react";

test("mounted authentication form", async (t) => {
  const dom = new JSDOM("<main></main>", { url: "https://example.test/" });
  const { document } = dom.window;
  const container = document.querySelector("main")!;
  const requests: Array<{
    resolve: (response: Response) => void;
    reject: (error: Error) => void;
  }> = [];
  const globals = {
    window: dom.window,
    self: dom.window,
    document,
    FormData: dom.window.FormData,
    React,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: () => new Promise<Response>((resolve, reject) => requests.push({ resolve, reject })),
  };
  const saved = Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  t.after(() => {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
    dom.window.close();
  });

  const push = t.mock.fn((href: string) => { void href; });
  const refresh = t.mock.fn(() => {});
  const finishAuthAttempt = t.mock.fn(() => {});
  const markAuthenticated = t.mock.fn(() => {});
  const markAwaitingVerification = t.mock.fn(() => {});
  const markUnknown = t.mock.fn(() => {});
  function mockModule(modulePath: string, exports: object) {
    const previous = require.cache[modulePath];
    const entry = new Module(modulePath);
    entry.exports = exports;
    entry.loaded = true;
    require.cache[modulePath] = entry;
    t.after(() => {
      if (previous) require.cache[modulePath] = previous;
      else delete require.cache[modulePath];
    });
  }
  mockModule(require.resolve("next/navigation"), {
    useRouter: () => ({ push, refresh }),
    useSearchParams: () => new URLSearchParams(dom.window.location.search),
  });
  mockModule(require.resolve("../components/auth/auth-state-provider"), {
    useAuthState: () => ({ finishAuthAttempt, markAuthenticated, markAwaitingVerification, markUnknown }),
  });

  const { createRoot } = await import("react-dom/client");
  const { AuthForm } = await import("../components/auth/auth-form");

  for (const { mode, social } of [
    { mode: "login", social: false },
    { mode: "register", social: false },
    { mode: "login", social: true },
  ] as const) {
    await t.test(`${mode} (${social ? "Google" : "email"}) recovers from rejected fetch`, async () => {
      const root = createRoot(container);
      try {
        for (const mock of [push, refresh, finishAuthAttempt, markAuthenticated, markAwaitingVerification, markUnknown]) {
          mock.mock.resetCalls();
        }
        await act(async () => root.render(React.createElement(AuthForm, { mode })));
        for (const input of container.querySelectorAll<HTMLInputElement>('input:not([type="checkbox"])')) {
          input.value = input.name === "email" ? "viewer@example.test"
            : input.name === "name" ? "Synthetic User"
              : "synthetic-test-passphrase";
        }
        const terms = container.querySelector<HTMLInputElement>('input[name="terms"]');
        if (terms) await act(async () => terms.click());
        const credentials = container.querySelector<HTMLButtonElement>('button[type="submit"]')!;
        const google = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
          (button) => button.textContent?.includes("Continue with Google"),
        )!;
        const button = social ? google : credentials;
        async function submit() {
          const count = requests.length;
          assert.equal(credentials.disabled, false);
          assert.equal(google.disabled, false);
          await act(async () => button.click());
          assert.equal(requests.length, count + 1);
          assert.equal(credentials.disabled, true);
          assert.equal(google.disabled, true);
          return requests[count];
        }

        const first = await submit();
        await act(async () => first.reject(new TypeError("Failed to fetch")));
        assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /connect|try again|network/i);
        assert.equal(credentials.disabled, false);
        assert.equal(google.disabled, false);
        assert.equal(finishAuthAttempt.mock.callCount(), 1);
        assert.equal(markUnknown.mock.callCount(), 1);
        assert.equal(markAuthenticated.mock.callCount(), 0);
        assert.equal(markAwaitingVerification.mock.callCount(), 0);
        assert.equal(push.mock.callCount(), 0);
        assert.equal(refresh.mock.callCount(), 0);

        // Retry with an ordinary HTTP error. The message must remain specific,
        // and neither response should mark the user authenticated.
        const retry = await submit();
        assert.equal(container.querySelector('[role="alert"]'), null);
        await act(async () => retry.resolve(Response.json({ message: "Synthetic API error" }, { status: 400 })));
        assert.equal(container.querySelector('[role="alert"]')?.textContent, "Synthetic API error");
        assert.equal(credentials.disabled, false);
        assert.equal(google.disabled, false);
        assert.equal(finishAuthAttempt.mock.callCount(), 2);
        assert.equal(markUnknown.mock.callCount(), 2);
        assert.equal(markAuthenticated.mock.callCount(), 0);
        assert.equal(markAwaitingVerification.mock.callCount(), 0);
        assert.equal(push.mock.callCount(), 0);
        assert.equal(refresh.mock.callCount(), 0);

        // The normal successful paths are still available after a failure.
        const successfulRetry = await submit();
        const data = social
          ? { url: "https://example.test/oauth", redirect: false }
          : mode === "register"
            ? { user: { id: "synthetic-user" } }
            : { token: "synthetic-token", user: { id: "synthetic-user" } };
        await act(async () => successfulRetry.resolve(Response.json(data)));
        assert.equal(container.querySelector('[role="alert"]'), null);
        assert.equal(finishAuthAttempt.mock.callCount(), 2);
        assert.equal(markUnknown.mock.callCount(), 3);
        if (mode === "register") {
          assert.match(container.querySelector('[role="status"]')?.textContent ?? "", /verify your email/i);
          assert.equal(markAwaitingVerification.mock.callCount(), 1);
          assert.equal(markAuthenticated.mock.callCount(), 0);
          assert.equal(credentials.disabled, false);
          assert.equal(google.disabled, false);
          assert.equal(push.mock.callCount(), 0);
        } else if (!social) {
          assert.equal(markAuthenticated.mock.callCount(), 1);
          assert.deepEqual(push.mock.calls.map((call) => call.arguments), [["/watchlist"]]);
          assert.equal(refresh.mock.callCount(), 1);
        } else {
          // OAuth keeps the loading state while the browser redirects. The
          // mocked response does not trigger that navigation.
          assert.equal(markAuthenticated.mock.callCount(), 0);
          assert.equal(credentials.disabled, true);
          assert.equal(google.disabled, true);
          assert.equal(push.mock.callCount(), 0);
        }
      } finally {
        await act(async () => root.unmount());
      }
    });
  }
});

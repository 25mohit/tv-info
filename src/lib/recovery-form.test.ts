import assert from "node:assert/strict";
import Module from "node:module";
import test from "node:test";
import { JSDOM } from "jsdom";
import React, { act } from "react";

test("mounted password recovery forms", async (t) => {
  const dom = new JSDOM("<main></main>", { url: "https://example.test/?token=synthetic-token" });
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
    // Better Auth captures fetch when the form's auth client is imported.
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

  const push = t.mock.fn((_href: string) => {});
  const navigationPath = require.resolve("next/navigation");
  const previousNavigation = require.cache[navigationPath];
  const navigation = new Module(navigationPath);
  navigation.exports = {
    useRouter: () => ({ push }),
    useSearchParams: () => new URLSearchParams(dom.window.location.search),
  };
  navigation.loaded = true;
  require.cache[navigationPath] = navigation;
  t.after(() => {
    if (previousNavigation) require.cache[navigationPath] = previousNavigation;
    else delete require.cache[navigationPath];
  });

  const { createRoot } = await import("react-dom/client");
  const { PasswordRecoveryForm } = await import("../components/auth/password-recovery-form");

  for (const mode of ["request", "reset"] as const) {
    for (const failure of ["network rejection", "API error"] as const) {
      await t.test(`${mode} handles ${failure}`, async (scenario) => {
        const root = createRoot(container);
        try {
          await act(async () => root.render(React.createElement(PasswordRecoveryForm, { mode })));
          for (const input of container.querySelectorAll("input")) {
            input.value = mode === "request" ? "viewer@example.test" : "synthetic-test-passphrase";
          }
          const button = container.querySelector<HTMLButtonElement>('button[type="submit"]')!;
          async function submit() {
            const count = requests.length;
            assert.equal(button.disabled, false);
            await act(async () => button.click());
            assert.equal(requests.length, count + 1);
            assert.equal(button.disabled, true);
            return requests[count];
          }

          push.mock.resetCalls();
          const first = await submit();
          const apiMessage = mode === "request" ? "Please wait before requesting another link." : "This test link has expired.";
          await act(async () => {
            if (failure === "network rejection") first.reject(new TypeError("Failed to fetch"));
            else first.resolve(Response.json({ message: apiMessage }, { status: 400 }));
          });
          const alert = container.querySelector('[role="alert"]');
          assert.ok(alert, "the failure is announced");
          if (failure === "API error") assert.equal(alert.textContent, apiMessage);
          else assert.match(alert.textContent ?? "", /retry|try again|network|connect|unable to|could not/i);
          assert.equal(button.disabled, false, "the form is ready for another submission");
          assert.equal(container.querySelector('[role="status"]'), null);
          assert.equal(push.mock.callCount(), 0);

          if (failure === "network rejection") {
            const retry = await submit();
            if (mode === "reset") scenario.mock.timers.enable({ apis: ["setTimeout"] });
            await act(async () => retry.resolve(Response.json({ status: true })));
            assert.equal(container.querySelector('[role="alert"]'), null);
            const status = container.querySelector('[role="status"]')?.textContent ?? "";
            assert.match(status, mode === "request" ? /reset link has been sent/i : /has been updated/i);
            if (mode === "reset") scenario.mock.timers.runAll();
            assert.deepEqual(push.mock.calls.map((call) => call.arguments), mode === "reset" ? [["/login"]] : []);
          }
        } finally {
          await act(async () => root.unmount());
        }
      });
    }
  }
});

import assert from "node:assert/strict";
import Module from "node:module";
import test from "node:test";
import { JSDOM, VirtualConsole } from "jsdom";
import React, { act, type ReactNode } from "react";

test("account sign-out failures remain visible and permit retry", async (t) => {
  const navigationErrors: Error[] = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (error: Error) => navigationErrors.push(error));
  const dom = new JSDOM("<main></main>", { url: "https://example.test/watchlist", virtualConsole });
  const container = dom.window.document.querySelector("main")!;
  const globals = { window: dom.window, self: dom.window, document: dom.window.document,
    React, IS_REACT_ACT_ENVIRONMENT: true };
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
  const markAnonymous = t.mock.fn(() => {});
  const requests: Array<{ resolve: (value: { error?: object }) => void; reject: (error: Error) => void }> = [];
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
  mockModule(require.resolve("../components/auth/auth-state-provider"), {
    useAuthState: () => ({ data: { user: { name: "Synthetic Viewer", email: "viewer@example.test", role: "user" } },
      status: "authenticated", isPending: false, markAnonymous }),
  });
  mockModule(require.resolve("../lib/auth-client"), {
    signOut: () => new Promise<{ error?: object }>((resolve, reject) => requests.push({ resolve, reject })),
  });
  // The real Radix menu closes on selection. Simulate that behavior without
  // depending on browser positioning APIs absent from jsdom.
  const MenuContext = React.createContext<{ open: boolean; setOpen: (value: boolean) => void }>({ open: true, setOpen: () => {} });
  function DropdownMenu({ children }: { children: ReactNode }) {
    const [open, setOpen] = React.useState(false);
    return React.createElement(MenuContext.Provider, { value: { open, setOpen } }, children);
  }
  function DropdownMenuTrigger() {
    const { setOpen } = React.useContext(MenuContext);
    return React.createElement("button", { onClick: () => setOpen(true) }, "Open account");
  }
  function DropdownMenuContent({ children }: { children: ReactNode }) {
    return React.useContext(MenuContext).open ? React.createElement("div", null, children) : null;
  }
  function DropdownMenuItem({ children, onSelect, disabled }: { children: ReactNode; onSelect?: () => void; disabled?: boolean }) {
    const { setOpen } = React.useContext(MenuContext);
    return onSelect ? React.createElement("button", { disabled, onClick: () => { onSelect(); setOpen(false); } }, children) : React.createElement("div", null, children);
  }
  const Pass = ({ children }: { children?: ReactNode }) => React.createElement("div", null, children);
  const SheetContext = React.createContext<{ open: boolean; onOpenChange: (value: boolean) => void }>({ open: false, onOpenChange: () => {} });
  function Sheet({ open, onOpenChange, children }: { open: boolean; onOpenChange: (value: boolean) => void; children: ReactNode }) {
    return React.createElement(SheetContext.Provider, { value: { open, onOpenChange } }, children);
  }
  function SheetTrigger() {
    const { onOpenChange } = React.useContext(SheetContext);
    return React.createElement("button", { onClick: () => onOpenChange(true) }, "Open mobile");
  }
  function SheetContent({ children }: { children: ReactNode }) {
    const { open, onOpenChange } = React.useContext(SheetContext);
    return open ? React.createElement("div", null, children,
      React.createElement("button", { onClick: () => onOpenChange(false) }, "Close mobile")) : null;
  }
  mockModule(require.resolve("../components/ui/dropdown-menu"), {
    DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
    DropdownMenuLabel: Pass, DropdownMenuSeparator: Pass,
  });
  mockModule(require.resolve("../components/ui/sheet"), {
    Sheet, SheetTrigger, SheetContent, SheetHeader: Pass, SheetTitle: Pass,
  });
  const { createRoot } = await import("react-dom/client");
  const { AccountMenu } = await import("../components/auth/account-menu");
  const { MobileNav } = await import("../components/layout/mobile-nav");
  function click(text: string) {
    const button = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.trim() === text);
    assert.ok(button, `missing button ${text}`);
    assert.equal(button.disabled, false);
    return act(async () => button.click());
  }
  function checkError() {
    assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /sign out.*try again/i);
    assert.equal(markAnonymous.mock.callCount(), 0);
    assert.equal(navigationErrors.length, 0);
  }
  for (const [name, Component, open] of [["desktop", AccountMenu, "Open account"], ["mobile", MobileNav, "Open mobile"]] as const) {
    await t.test(name, async () => {
      const root = createRoot(container);
      markAnonymous.mock.resetCalls();
      navigationErrors.length = 0;
      try {
        await act(async () => root.render(React.createElement(Component)));
        await click(open);
        await click("Sign out");
        await act(async () => requests.at(-1)!.resolve({ error: { message: "private server detail" } }));
        checkError();
        assert.doesNotMatch(container.textContent ?? "", /private server detail/);
        if (name === "mobile") {
          await click("Close mobile");
          checkError();
        }
        await click(open);
        await click("Sign out");
        assert.equal(container.querySelector('[role="alert"]'), null);
        await act(async () => requests.at(-1)!.reject(new Error("network unavailable")));
        checkError();
        if (name === "desktop") await click(open);
        await click("Sign out");
        assert.equal(container.querySelector('[role="alert"]'), null);
        // jsdom does not implement full navigation; verify successful retry
        // still marks the session anonymous, without claiming a real redirect.
        await act(async () => requests.at(-1)!.resolve({}));
        assert.equal(markAnonymous.mock.callCount(), 1);
        assert.equal(navigationErrors.length, 1);
        assert.match(navigationErrors[0].message, /navigation/);
      } finally {
        await act(async () => root.unmount());
      }
    });
  }
});

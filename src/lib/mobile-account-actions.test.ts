import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { MobileAccountActions } from "../components/auth/mobile-account-actions";

type Props = ComponentProps<typeof MobileAccountActions>;

function render(auth: Props["auth"], signingOut = false) {
  return renderToStaticMarkup(createElement(MobileAccountActions, {
    auth,
    signingOut,
    onNavigate: () => {},
    onSignOut: () => {},
  }));
}

const user = { user: { role: "user" } };

test("confirmed anonymous mobile navigation offers sign in only", () => {
  const html = render({ status: "anonymous", data: null });
  assert.match(html, /href="\/login"/);
  assert.doesNotMatch(html, /Sign out|href="\/admin"/);
});

test("verified signed-in mobile navigation offers sign out, not sign in", () => {
  const html = render({ status: "authenticated", data: user });
  assert.match(html, /Sign out/);
  assert.doesNotMatch(html, /href="\/login"|href="\/admin"/);
});

test("verified admins can access admin from mobile navigation", () => {
  for (const role of ["admin", ["user", "admin"]]) {
    const html = render({ status: "authenticated", data: { user: { role } } });
    assert.match(html, /href="\/admin"/);
    assert.match(html, /Sign out/);
  }
});

test("checking, hydrating and unverified states show no account action", () => {
  for (const status of ["checking", "hydrating", "unverified"] as const) {
    assert.equal(render({ status, data: null }), "");
    assert.equal(render({ status, data: user }), "");
  }
});

test("sign-out in progress cannot be selected again", () => {
  const html = render({ status: "authenticated", data: user }, true);
  assert.match(html, /disabled=""/);
  assert.match(html, /Signing out/);
  assert.doesNotMatch(html, /href="\/login"/);
});

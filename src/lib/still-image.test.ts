import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import { StillImage } from "../components/shared/still-image";

test("a failed still uses the placeholder and accepts a replacement source", (t) => {
  const { window } = new JSDOM("", { url: "http://localhost/" });
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container);
  t.after(() => {
    act(() => root.unmount());
    window.close();
  });

  const props = { alt: "Episode still", sizes: "100vw" };
  function render(src?: string) {
    act(() => root.render(createElement(StillImage, { ...props, src })));
  }

  render("/missing-still.jpg");
  const frame = container.firstElementChild!;
  const broken = frame.querySelector("img")!;
  assert.equal(broken.alt, props.alt);
  act(() => broken.dispatchEvent(new window.Event("error")));

  assert.equal(frame.querySelector("img"), null);
  const fallback = frame.querySelector<HTMLElement>('[role="img"]')!;
  assert.equal(fallback.getAttribute("aria-label"), props.alt);
  assert.equal(fallback.getAttribute("aria-hidden"), null);
  assert.ok(fallback.querySelector("svg"));

  render("/replacement-still.jpg");
  const replacement = frame.querySelector("img")!;
  assert.match(decodeURIComponent(replacement.src), /replacement-still\.jpg/);
  assert.equal(frame.querySelector('[role="img"]'), null);

  render();
  const missing = frame.querySelector('[aria-hidden="true"]');
  assert.ok(missing?.querySelector("svg"));
});

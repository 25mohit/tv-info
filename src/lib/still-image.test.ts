import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import { StillImage } from "../components/shared/still-image";

test("failed episode stills fall back and retry when the source changes", (t) => {
  const { window } = new JSDOM("", { url: "http://localhost/" });
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container);
  t.after(() => {
    act(() => root.unmount());
    window.close();
  });

  const title = "Still from the pilot";
  function render(src?: string, alt = title) {
    act(() => root.render(createElement(StillImage, { src, alt, sizes: "50vw", priority: true })));
  }
  function fail(image: HTMLImageElement) {
    act(() => {
      image.dispatchEvent(new window.Event("error"));
    });
  }

  render();
  const frame = container.firstElementChild!;
  assert.ok(frame.classList.contains("aspect-video"));
  assert.ok(frame.querySelector('[aria-hidden="true"] svg'));

  render("/unavailable.jpg");
  const broken = frame.querySelector("img")!;
  assert.equal(broken.alt, title);
  fail(broken);
  assert.equal(frame.querySelectorAll("img").length, 0);
  const placeholder = frame.querySelector('[role="img"]')!;
  assert.equal(placeholder.getAttribute("aria-label"), title);
  assert.ok(placeholder.querySelector("svg"));

  render("/replacement.jpg");
  const replacement = frame.querySelector("img")!;
  assert.match(decodeURIComponent(replacement.src), /replacement\.jpg/);
  assert.equal(replacement.sizes, "50vw");
  assert.notEqual(replacement.loading, "lazy");

  render("/unavailable.jpg", "");
  const decorative = frame.querySelector("img")!;
  assert.equal(decorative.alt, "");
  fail(decorative);
  assert.equal(frame.querySelectorAll('img, [role="img"], [aria-label]').length, 0);
  assert.ok(frame.querySelector('[aria-hidden="true"] svg'));
});

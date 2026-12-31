import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import { PosterImage } from "../components/shared/poster-image";

test("a failed poster uses the missing-art fallback and retries a new source", (t) => {
  const { window } = new JSDOM("", { url: "http://localhost/" });
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container);
  t.after(() => {
    act(() => root.unmount());
    window.close();
  });

  const props = { alt: "Sample Film poster", sizes: "25vw", priority: true };
  function render(src?: string) {
    act(() => root.render(createElement(PosterImage, { ...props, src })));
  }

  render();
  const frame = container.firstElementChild!;
  assert.ok(frame.classList.contains("aspect-2/3"));
  assert.equal(frame.textContent, "SF");
  const fallback = frame.firstElementChild as HTMLElement;
  assert.equal(fallback.getAttribute("aria-hidden"), "true");

  render("/missing.jpg");
  const broken = frame.querySelector("img")!;
  assert.equal(broken.alt, props.alt);
  act(() => {
    broken.dispatchEvent(new window.Event("error"));
  });
  assert.equal(frame.querySelector("img"), null);
  const failed = frame.querySelector<HTMLElement>('[role="img"]')!;
  assert.equal(failed.getAttribute("aria-label"), props.alt);
  assert.equal(failed.textContent, fallback.textContent);
  assert.equal(failed.style.background, fallback.style.background);

  render("/replacement.jpg");
  const replacement = frame.querySelector("img")!;
  assert.notEqual(replacement, broken);
  assert.equal(replacement.alt, props.alt);
  assert.equal(replacement.sizes, props.sizes);
  assert.notEqual(replacement.loading, "lazy");
  assert.match(decodeURIComponent(replacement.src), /replacement\.jpg/);

  render("/missing.jpg");
  assert.match(decodeURIComponent(frame.querySelector("img")!.src), /missing\.jpg/);
});

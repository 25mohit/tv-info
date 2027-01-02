import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import type { UpcomingReleaseItem } from "./data/types";

function release(entityType: UpcomingReleaseItem["entityType"]): UpcomingReleaseItem {
  return {
    entityType,
    id: entityType,
    publicId: entityType,
    slug: entityType,
    title: `Sample ${entityType}`,
    views: 0,
    likes: 0,
    score: 0,
  };
}

test("missing or invalid dates keep both upcoming releases visible", async () => {
  const { UpcomingReleases } = await import("../components/home/upcoming-releases");
  // Standalone tsx uses React.createElement for JSX.
  const previous = Object.getOwnPropertyDescriptor(globalThis, "React");
  Object.assign(globalThis, { React });
  try {
    for (const releaseDate of ["not-a-date", "2027-02-29", undefined]) {
      const items = [
        { ...release("series"), releaseDate },
        { ...release("movie"), releaseDate: "2027-01-20" },
      ];
      const html = renderToStaticMarkup(React.createElement(UpcomingReleases, { items }));
      const cards = JSDOM.fragment(html).querySelectorAll("a");
      assert.equal(cards.length, 2);
      assert.match(cards[0].textContent!, /Coming soon/);
      assert.match(cards[1].textContent!, /Jan 20/);
    }
  } finally {
    if (previous) Object.defineProperty(globalThis, "React", previous);
    else Reflect.deleteProperty(globalThis, "React");
  }
});

test("upcoming release filters expose the active selection and corresponding cards", async () => {
  const dom = new JSDOM("<div id='root'></div>", { url: "http://localhost/" });
  const globals = {
    window: dom.window,
    self: dom.window,
    document: dom.window.document,
    React,
    IS_REACT_ACT_ENVIRONMENT: true,
    IntersectionObserver: undefined,
  };
  const saved = Object.keys(globals).map(
    (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const,
  );
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  try {
    const { createRoot } = await import("react-dom/client");
    const { UpcomingReleases } = await import("../components/home/upcoming-releases");
    const container = dom.window.document.querySelector("#root")!;
    const root = createRoot(container);
    try {
      await act(async () => {
        root.render(React.createElement(UpcomingReleases, {
          items: [release("series"), release("movie")],
        }));
      });
      const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button"));
      assert.deepEqual(buttons.map((button) => button.textContent?.toLowerCase()), [
        "all", "series", "movies",
      ]);
      const state = () => ({
        pressed: buttons.map((button) => button.getAttribute("aria-pressed")),
        titles: Array.from(container.querySelectorAll("h3")).map((card) => card.textContent),
      });
      const states = [state()];
      for (const index of [1, 2, 0]) {
        await act(async () => buttons[index].click());
        states.push(state());
      }
      assert.deepEqual(states, [
        { pressed: ["true", "false", "false"], titles: ["Sample series", "Sample movie"] },
        { pressed: ["false", "true", "false"], titles: ["Sample series"] },
        { pressed: ["false", "false", "true"], titles: ["Sample movie"] },
        { pressed: ["true", "false", "false"], titles: ["Sample series", "Sample movie"] },
      ]);
      const group = container.querySelector('[role="group"][aria-label="Filter upcoming releases"]');
      assert.ok(group);
      assert.deepEqual(Array.from(group.querySelectorAll("button")), buttons);
      assert.deepEqual(buttons.map((button) => button.getAttribute("type")), ["button", "button", "button"]);
    } finally {
      await act(async () => root.unmount());
    }
  } finally {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
    dom.window.close();
  }
});

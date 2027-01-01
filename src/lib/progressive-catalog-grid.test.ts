import assert from "node:assert/strict";
import Module from "node:module";
import test from "node:test";
import React, { act } from "react";
import { JSDOM } from "jsdom";
import type { Movie } from "@/lib/data/types";

function movie(id: string): Movie {
  return {
    id,
    publicId: id,
    slug: id,
    title: id,
    overview: "",
    genres: [],
    status: "released",
  };
}

test("progressive catalog grid", async (t) => {
  const dom = new JSDOM("<div id='root'></div>", {
    url: "http://localhost/",
  });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    React,
    IS_REACT_ACT_ENVIRONMENT: true,
    IntersectionObserver: undefined,
  };
  const saved = Object.keys(globals).map(
    (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const,
  );
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, {
      value,
      configurable: true,
      writable: true,
    });
  }
  t.after(() => {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
    dom.window.close();
  });

  function mockModule(path: string, exports: object) {
    const resolved = require.resolve(path);
    const previous = require.cache[resolved];
    const mocked = new Module(resolved);
    mocked.exports = exports;
    mocked.loaded = true;
    require.cache[resolved] = mocked;
    t.after(() => {
      if (previous) require.cache[resolved] = previous;
      else delete require.cache[resolved];
    });
  }

  const calls: string[] = [];
  const pending: Array<(response: Response) => void> = [];
  mockModule("./public-backend-client", {
    fetchPublicBackend: (path: string) => {
      calls.push(path);
      return new Promise<Response>((resolve) => pending.push(resolve));
    },
  });
  mockModule("next/navigation", { useRouter: () => ({ push() {} }) });
  mockModule("../components/movie/movie-card", {
    MovieCard: ({ movie }: { movie: Movie }) =>
      React.createElement("article", null, movie.title),
  });
  mockModule("../components/person/person-card", { PersonCard: () => null });
  mockModule("../components/series/series-card", { SeriesCard: () => null });

  const { createRoot } = await import("react-dom/client");
  const { ProgressiveCatalogGrid } =
    await import("@/components/catalog/progressive-catalog-grid");
  const container = dom.window.document.querySelector("#root")!;
  const otherControl = dom.window.document.createElement("button");
  otherControl.textContent = "Outside the catalog";
  dom.window.document.body.append(otherControl);

  async function mount() {
    calls.length = 0;
    pending.length = 0;
    const root = createRoot(container);
    await act(async () => {
      root.render(
        React.createElement(ProgressiveCatalogGrid, {
          kind: "movie",
          initialItems: [movie("first")],
          initialHasMore: true,
          params: { originCountry: "NG" },
        }),
      );
    });
    return root;
  }
  function button() {
    const control = container.querySelector<HTMLButtonElement>("button");
    assert.ok(control);
    return control;
  }
  const titles = () =>
    Array.from(container.querySelectorAll("article")).map(
      (card) => card.textContent,
    );
  async function answer(response: Response) {
    const resolve = pending.shift();
    assert.ok(resolve);
    await act(async () => resolve(response));
  }
  function page(index: number) {
    const params = new URL(calls[index], "http://localhost").searchParams;
    assert.equal(params.get("type"), "movie");
    assert.equal(params.get("pageSize"), "12");
    assert.equal(params.get("originCountry"), "NG");
    return params.get("page");
  }

  await t.test(
    "manual loading without IntersectionObserver hands focus to search on the final page",
    async () => {
      const root = await mount();
      try {
        assert.equal(button().textContent, "Load more");
        assert.equal(button().type, "button");
        button().focus();
        assert.equal(dom.window.document.activeElement, button());
        await act(async () => button().click());
        assert.equal(button().getAttribute("aria-disabled"), "true");
        assert.equal(dom.window.document.activeElement, button());
        assert.equal(calls.length, 1);
        assert.equal(page(0), "4");
        await answer(
          Response.json({ items: [movie("second")], hasMore: false }),
        );
        assert.deepEqual(titles(), ["first", "second"]);
        assert.equal(container.querySelector("button"), null);
        const section = container.querySelector(
          'section[aria-label="Search movies"]',
        );
        assert.ok(section);
        assert.equal(section.getAttribute("tabindex"), "-1");
        assert.ok(section.querySelector('input[type="search"]'));
        assert.equal(dom.window.document.activeElement, section);
      } finally {
        await act(async () => root.unmount());
      }
    },
  );

  await t.test(
    "manual completion respects focus moved away while the request was pending",
    async () => {
      const root = await mount();
      try {
        button().focus();
        await act(async () => button().click());
        assert.equal(dom.window.document.activeElement, button());
        otherControl.focus();
        assert.equal(dom.window.document.activeElement, otherControl);
        await answer(
          Response.json({ items: [movie("second")], hasMore: false }),
        );
        assert.equal(container.querySelector("button"), null);
        assert.ok(container.querySelector('input[type="search"]'));
        assert.equal(dom.window.document.activeElement, otherControl);
      } finally {
        await act(async () => root.unmount());
      }
    },
  );

  await t.test(
    "idle observer, concurrent triggers, retry and automatic loading",
    async () => {
      let intersect = () => {};
      class MockObserver {
        constructor(callback: IntersectionObserverCallback) {
          intersect = () =>
            callback(
              [{ isIntersecting: true } as IntersectionObserverEntry],
              this as unknown as IntersectionObserver,
            );
        }
        observe() {}
        disconnect() {}
      }
      Object.defineProperty(globalThis, "IntersectionObserver", {
        value: MockObserver,
        configurable: true,
        writable: true,
      });
      const root = await mount();
      try {
        assert.equal(calls.length, 0);
        assert.equal(button().textContent, "Load more");
        await act(async () => {
          button().click();
          intersect();
          button().click();
        });
        assert.equal(calls.length, 1);
        assert.equal(page(0), "4");
        await answer(new Response(null, { status: 503 }));
        assert.equal(button().textContent, "Try loading again");
        await act(async () => button().click());
        assert.equal(calls.length, 2);
        assert.equal(page(1), "4");
        await answer(
          Response.json({
            items: [movie("first"), movie("second")],
            hasMore: true,
          }),
        );
        assert.deepEqual(titles(), ["first", "second"]);
        assert.equal(button().textContent, "Load more");
        otherControl.focus();
        assert.equal(dom.window.document.activeElement, otherControl);
        await act(async () => intersect());
        assert.equal(calls.length, 3);
        assert.equal(page(2), "5");
        await answer(
          Response.json({ items: [movie("third")], hasMore: false }),
        );
        assert.deepEqual(titles(), ["first", "second", "third"]);
        assert.ok(container.querySelector('input[type="search"]'));
        assert.equal(dom.window.document.activeElement, otherControl);
      } finally {
        await act(async () => root.unmount());
      }
    },
  );

  await t.test(
    "automatic final load preserves focus when Load more is focused",
    async () => {
      let intersect = () => {};
      class MockObserver {
        constructor(callback: IntersectionObserverCallback) {
          intersect = () =>
            callback(
              [{ isIntersecting: true } as IntersectionObserverEntry],
              this as unknown as IntersectionObserver,
            );
        }
        observe() {}
        disconnect() {}
      }
      Object.defineProperty(globalThis, "IntersectionObserver", {
        value: MockObserver,
        configurable: true,
        writable: true,
      });
      const root = await mount();
      try {
        button().focus();
        await act(async () => intersect());
        assert.equal(calls.length, 1);
        assert.equal(dom.window.document.activeElement, button());
        await answer(
          Response.json({
            items: [movie("last")],
            hasMore: false,
          }),
        );
        const section = container.querySelector(
          'section[aria-label="Search movies"]',
        );
        assert.ok(
          dom.window.document.activeElement === section,
          "Focus should move to the search section",
        );
        assert.equal(dom.window.document.activeElement, section);
      } finally {
        await act(async () => root.unmount());
      }
    },
  );
});

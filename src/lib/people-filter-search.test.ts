import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import React, { act, createElement } from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";

import { PeopleFilterBar } from "../components/person/people-filter-bar";

type Request = {
  signal: AbortSignal;
  respond: (response: Response) => void;
};

async function mountFilter(t: TestContext) {
  const { window } = new JSDOM("", { url: "http://localhost/people" });
  const globals = {
    React,
    window,
    document: window.document,
    FormData: window.FormData,
    HTMLFormElement: window.HTMLFormElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, globals);
  const { createRoot } = await import("react-dom/client");
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container);
  t.after(() => {
    act(() => root.unmount());
    window.close();
    for (const key of Object.keys(globals)) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  });

  const requests = new Map<string, (request: Request) => void>();
  t.mock.method(globalThis, "fetch", (path: string, options: { signal: AbortSignal }) => {
    const url = new URL(path, window.location.origin);
    assert.equal(url.pathname, "/api/search/people");
    assert.equal(url.searchParams.get("external"), "1");
    const started = requests.get(url.searchParams.get("q") ?? "");
    assert.ok(started, "unexpected People preview lookup");
    return new Promise<Response>((respond) => started({ signal: options.signal, respond }));
  });

  const routes: string[] = [];
  const noop = () => {};
  const router = { back: noop, forward: noop, refresh: noop, replace: noop, prefetch: noop, push: (url: string) => routes.push(url) };
  act(() => {
    root.render(createElement(AppRouterContext.Provider, { value: router },
      createElement(PathnameContext.Provider, { value: "/people" },
        createElement(SearchParamsContext.Provider, { value: new URLSearchParams("role=cast&page=3") },
          createElement(PeopleFilterBar, { options: { genders: [], countries: [], series: [] } }),
        ),
      ),
    ));
  });
  const input = container.querySelector<HTMLInputElement>('input[name="q"]')!;
  act(() => input.focus());
  const setInputValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;

  function typeQuery(query: string) {
    const started = new Promise<Request>((resolve) => requests.set(query, resolve));
    act(() => {
      setInputValue.call(input, query);
      input.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
    return started;
  }

  const preview = () => container.querySelector("#people-search-previews")?.textContent ?? "";
  return { window, container, input, typeQuery, preview, routes };
}

function peopleResponse(...names: string[]) {
  return Response.json({
    people: names.map((name) => {
      const slug = name.toLowerCase();
      return { id: slug, publicId: `public-${slug}`, name, slug };
    }),
  });
}

test("a failed replacement lookup clears the previous matches and differs from an empty response", { timeout: 5000 }, async (t) => {
  const { window, input, typeQuery, preview, routes } = await mountFilter(t);
  const first = await typeQuery("Alpha");
  await act(async () => first.respond(peopleResponse("Alpha")));
  assert.match(preview(), /Alpha/);

  const pendingFailure = typeQuery("Beta");
  const whilePending = preview();
  const failed = await pendingFailure;
  await act(async () => failed.respond(new Response(null, { status: 503 })));
  assert.doesNotMatch(preview(), /Alpha|Searching people|No people match/);
  assert.match(preview(), /Search is temporarily unavailable/);
  assert.doesNotMatch(whilePending, /Alpha/);
  assert.match(whilePending, /Searching people/);
  assert.equal(window.document.activeElement, input);

  const empty = await typeQuery("No result");
  await act(async () => empty.respond(peopleResponse()));
  assert.match(preview(), /No people match “No result”/);
  assert.doesNotMatch(preview(), /temporarily unavailable/);
  act(() => input.form?.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })));
  assert.deepEqual(routes, ["/people?role=cast&q=No+result"]);
});

test("a response from a canceled lookup cannot replace newer selectable people", { timeout: 5000 }, async (t) => {
  const { container, typeQuery, preview, routes } = await mountFilter(t);
  const older = await typeQuery("Gamma");
  const latest = await typeQuery("Delta");
  assert.equal(older.signal.aborted, true);
  await act(async () => latest.respond(peopleResponse("Delta")));
  assert.match(preview(), /Delta/);
  await act(async () => older.respond(peopleResponse("Gamma")));
  assert.match(preview(), /Delta/);
  assert.doesNotMatch(preview(), /Gamma/);
  const match = [...container.querySelectorAll<HTMLButtonElement>("#people-search-previews button")]
    .find((button) => button.textContent?.includes("Delta"));
  assert.ok(match);
  act(() => match.click());
  assert.deepEqual(routes, ["/person/delta/public-delta"]);
});

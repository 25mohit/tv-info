import assert from "node:assert/strict";
import test from "node:test";

import type { Person, SearchResults } from "./data/types";
import {
  PEOPLE_PREVIEW_DEBOUNCE_MS,
  createPeoplePreviewLifecycle,
  peoplePreviewPath,
  toPeoplePreview,
  type PeoplePreviewState,
} from "./people-preview";
import { EMPTY_SEARCH_RESULTS } from "./search-lifecycle";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => { resolve = next; });
  return { promise, resolve };
}

function response(people: Person[]) {
  const results: SearchResults = { series: [], people, movies: [] };
  return Response.json(results);
}

const person = (name: string): Person => ({ id: name, publicId: name, slug: name, name });
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function collector(requests: { promise: Promise<Response>; resolve: (value: Response) => void }[]) {
  let state: PeoplePreviewState = { loading: false, results: EMPTY_SEARCH_RESULTS, people: [] };
  const lifecycle = createPeoplePreviewLifecycle(
    (next) => { state = toPeoplePreview(next); },
    {
      debounceMs: 0,
      fetcher: async () => requests.shift()!.promise,
    },
  );
  return { lifecycle, getState: () => state };
}

test("the people preview endpoint is the inline people filter path", () => {
  assert.equal(peoplePreviewPath("Ada Lovelace"), "/api/search/people?q=Ada%20Lovelace&external=1");
  assert.equal(PEOPLE_PREVIEW_DEBOUNCE_MS, 150);
});

test("a failed second lookup clears the previous people and reports an error, not an empty result", async () => {
  const first = deferred<Response>();
  const failed = deferred<Response>();
  const { lifecycle, getState } = collector([first, failed]);

  lifecycle.start("Alpha");
  await tick();
  first.resolve(response([person("Alpha person")]));
  await tick();
  assert.deepEqual(getState().people, [person("Alpha person")]);
  assert.equal(getState().error, undefined);

  lifecycle.start("Beta");
  await tick();
  failed.resolve(new Response(null, { status: 503 }));
  await tick();

  assert.equal(getState().loading, false);
  assert.deepEqual(getState().people, []);
  assert.equal(getState().error, true);
});

test("out-of-order responses never replace the latest people preview", async () => {
  const gamma = deferred<Response>();
  const delta = deferred<Response>();
  const { lifecycle, getState } = collector([gamma, delta]);

  lifecycle.start("Gamma");
  await tick();
  lifecycle.start("Delta");
  await tick();
  assert.deepEqual(getState(), { loading: true, results: EMPTY_SEARCH_RESULTS, people: [] });

  delta.resolve(response([person("Delta person")]));
  await tick();
  gamma.resolve(response([person("Gamma person")]));
  await tick();

  assert.equal(getState().loading, false);
  assert.deepEqual(getState().people, [person("Delta person")]);
  assert.equal(getState().error, undefined);
});

test("a successful empty result keeps the preview empty without an error", async () => {
  const empty = deferred<Response>();
  const { lifecycle, getState } = collector([empty]);

  lifecycle.start("Nobody");
  await tick();
  empty.resolve(response([]));
  await tick();

  assert.equal(getState().loading, false);
  assert.deepEqual(getState().people, []);
  assert.equal(getState().error, undefined);
});

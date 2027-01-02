import assert from "node:assert/strict";
import test from "node:test";

import { EMPTY_SEARCH_RESULTS, SearchLifecycle, uncommittedSearchQuery, type SearchLifecycleState } from "./search-lifecycle";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => { resolve = next; });
  return { promise, resolve };
}

function response(results: SearchLifecycleState["results"]) {
  return Response.json(results);
}

const results = (name: string): SearchLifecycleState["results"] => ({
  series: [],
  people: [{ id: name, publicId: name, slug: name, name }],
  movies: [],
});
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test("the default fetcher works with a browser-style receiver check", async (t) => {
  t.mock.method(globalThis, "fetch", async function (this: unknown) {
    if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
    return response(results("found"));
  });
  const completed = deferred<SearchLifecycleState>();
  const lifecycle = new SearchLifecycle({
    debounceMs: 0,
    onStateChange: (state) => { if (!state.loading) completed.resolve(state); },
  });

  lifecycle.start("ab");
  assert.deepEqual((await completed.promise).results, results("found"));
});

test("below-threshold input clears pending state and ignores an abort-ignoring response", async () => {
  const first = deferred<Response>();
  const signals: AbortSignal[] = [];
  let state: SearchLifecycleState = { loading: false, results: EMPTY_SEARCH_RESULTS };
  const lifecycle = new SearchLifecycle({
    debounceMs: 0,
    fetcher: async (_input, init) => {
      signals.push(init?.signal as AbortSignal);
      return first.promise;
    },
    onStateChange: (next) => { state = next; },
  });

  lifecycle.start("ab");
  assert.deepEqual(state, { loading: true, results: EMPTY_SEARCH_RESULTS });
  await tick();
  lifecycle.start("a");
  assert.deepEqual(state, { loading: false, results: EMPTY_SEARCH_RESULTS });
  assert.equal(signals[0].aborted, true);

  first.resolve(response(results("stale")));
  await tick();
  assert.deepEqual(state, { loading: false, results: EMPTY_SEARCH_RESULTS });
});

test("closing then reopening clears the old request before the new query resolves", async () => {
  const first = deferred<Response>();
  const second = deferred<Response>();
  const requests = [first, second];
  let state: SearchLifecycleState = { loading: false, results: EMPTY_SEARCH_RESULTS };
  const lifecycle = new SearchLifecycle({
    debounceMs: 0,
    fetcher: async () => requests.shift()!.promise,
    onStateChange: (next) => { state = next; },
  });

  lifecycle.start("ab");
  await tick();
  lifecycle.cancel();
  assert.deepEqual(state, { loading: false, results: EMPTY_SEARCH_RESULTS });
  lifecycle.start("cd");
  await tick();
  first.resolve(response(results("closed")));
  second.resolve(response(results("reopened")));
  await tick();

  assert.equal(state.loading, false);
  assert.equal(state.results.people[0]?.id, "reopened");
});

test("the latest query wins when mock responses arrive out of order", async () => {
  const initial = deferred<Response>();
  const stale = deferred<Response>();
  const latest = deferred<Response>();
  const requests = [initial, stale, latest];
  let state: SearchLifecycleState = { loading: false, results: EMPTY_SEARCH_RESULTS };
  const lifecycle = new SearchLifecycle({
    debounceMs: 0,
    fetcher: async () => requests.shift()!.promise,
    onStateChange: (next) => { state = next; },
  });

  lifecycle.start("first");
  await tick();
  initial.resolve(response(results("first")));
  await tick();
  assert.equal(state.results.people[0]?.id, "first");

  lifecycle.start("stale");
  await tick();
  lifecycle.start("latest");
  assert.deepEqual(state, { loading: true, results: EMPTY_SEARCH_RESULTS });
  await tick();
  latest.resolve(response(results("latest")));
  await tick();
  stale.resolve(response(results("stale")));
  await tick();

  assert.equal(state.loading, false);
  assert.equal(state.results.people[0]?.id, "latest");
});

test("catalog search clears prior results immediately and distinguishes HTTP/network errors from empty results", async () => {
  const first = deferred<Response>();
  const failed = deferred<Response>();
  const empty = deferred<Response>();
  const retry = deferred<Response>();
  const requests = [first, failed, empty, retry];
  const paths: string[] = [];
  let state: SearchLifecycleState = { loading: false, results: EMPTY_SEARCH_RESULTS };
  const lifecycle = new SearchLifecycle({
    debounceMs: 0,
    requestPath: (query) => `/api/search/people?q=${encodeURIComponent(query)}&external=1`,
    fetcher: async (path) => {
      paths.push(String(path));
      return requests.shift()!.promise;
    },
    onStateChange: (next) => { state = next; },
  });

  lifecycle.start("first");
  await tick();
  first.resolve(response(results("first")));
  await tick();
  assert.deepEqual(state.results, results("first"));
  assert.equal(paths[0], "/api/search/people?q=first&external=1");

  lifecycle.start("failed query");
  assert.deepEqual(state, { loading: true, results: EMPTY_SEARCH_RESULTS });
  await tick();
  failed.resolve(new Response(null, { status: 503 }));
  await tick();
  assert.deepEqual(state, { loading: false, results: EMPTY_SEARCH_RESULTS, error: true });

  lifecycle.start("empty");
  await tick();
  empty.resolve(response(EMPTY_SEARCH_RESULTS));
  await tick();
  assert.deepEqual(state, { loading: false, results: EMPTY_SEARCH_RESULTS });

  lifecycle.start("retry");
  await tick();
  retry.resolve(response(results("retried")));
  await tick();
  assert.deepEqual(state.results, results("retried"));
  assert.equal(state.error, undefined);
});

test("catalog search reports network failure, ignores cancelled failures, and recovers", async () => {
  let rejectFirst!: (reason: Error) => void;
  const first = new Promise<Response>((_resolve, reject) => { rejectFirst = reject; });
  const successful = deferred<Response>();
  let calls = 0;
  let state: SearchLifecycleState = { loading: false, results: EMPTY_SEARCH_RESULTS };
  const lifecycle = new SearchLifecycle({
    debounceMs: 0,
    fetcher: async () => {
      calls++;
      if (calls === 1) return first;
      if (calls === 2) throw new Error("offline");
      return successful.promise;
    },
    onStateChange: (next) => { state = next; },
  });
  lifecycle.start("old");
  await tick();
  lifecycle.start("new");
  await tick();
  await tick();
  assert.deepEqual(state, { loading: false, results: EMPTY_SEARCH_RESULTS, error: true });
  lifecycle.start("new");
  await tick();
  rejectFirst(new Error("late rejection"));
  await tick();
  assert.deepEqual(state, { loading: true, results: EMPTY_SEARCH_RESULTS });
  successful.resolve(response(results("new")));
  await tick();
  assert.deepEqual(state, { loading: false, results: results("new") });
});


test("full-page previews exclude short, committed and navigation-pending queries", () => {
  assert.equal(uncommittedSearchQuery(" a ", "", null), "");
  assert.equal(uncommittedSearchQuery("  Delta  ", "Delta", null), "");
  assert.equal(uncommittedSearchQuery("Delta", "Previous", "Delta"), "");
  assert.equal(uncommittedSearchQuery("  New query  ", "Delta", "Delta"), "New query");
});

test("committing a pending full-page preview clears loading and ignores its late result", async () => {
  const pending = deferred<Response>();
  const next = deferred<Response>();
  const requests = [pending, next];
  let state: SearchLifecycleState = { loading: false, results: EMPTY_SEARCH_RESULTS };
  const lifecycle = new SearchLifecycle({
    debounceMs: 0,
    fetcher: async () => requests.shift()!.promise,
    onStateChange: (value) => { state = value; },
  });

  lifecycle.start(uncommittedSearchQuery("Delta", "Previous", null));
  await tick();
  assert.equal(state.loading, true);

  lifecycle.start(uncommittedSearchQuery("Delta", "Previous", "Delta"));
  assert.deepEqual(state, { loading: false, results: EMPTY_SEARCH_RESULTS });
  pending.resolve(response(results("stale")));
  await tick();
  assert.deepEqual(state, { loading: false, results: EMPTY_SEARCH_RESULTS });

  lifecycle.start(uncommittedSearchQuery("Echo", "Delta", null));
  await tick();
  next.resolve(response(results("fresh")));
  await tick();
  assert.deepEqual(state, { loading: false, results: results("fresh") });
});

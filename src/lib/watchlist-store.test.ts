import assert from "node:assert/strict";
import test from "node:test";

import {
  GUEST_WATCHLIST_KEY,
  WatchlistStore,
  accountWatchlistKey,
  watchlistIdentity,
  type WatchlistEntry,
} from "./watchlist-store";

class MemoryStorage {
  readonly values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

const entry = (seriesId: string, status: WatchlistEntry["status"] = "planned"): WatchlistEntry => ({
  seriesId,
  slug: `show-${seriesId}`,
  title: `Show ${seriesId}`,
  status,
  addedAt: 1,
});

function watchlistApi(initial: Record<string, WatchlistEntry[]>) {
  const server = new Map(Object.entries(initial).map(([userId, entries]) => [userId, [...entries]]));
  const calls: { userId: string; path: string; method: string; body?: unknown }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const path = String(input);
    const headers = new Headers(init?.headers);
    const userId = headers.get("x-watchlist-user-id") ?? "";
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ userId, path, method, body });
    const current = server.get(userId) ?? [];
    if (method === "GET") return Response.json({ entries: current });
    if (method === "POST" && path.includes("merge=guest")) {
      const incoming = (body as { entries: WatchlistEntry[] }).entries;
      const existingIds = new Set(current.map(watchlistIdentity));
      server.set(userId, [...current, ...incoming.filter((item) => !existingIds.has(watchlistIdentity(item)))]);
      return Response.json({ ok: true }, { status: 201 });
    }
    return Response.json({ ok: true });
  };
  return { server, calls, fetcher };
}

test("merges only new guest entries and keeps the server version authoritative", async () => {
  const storage = new MemoryStorage();
  storage.setItem(GUEST_WATCHLIST_KEY, JSON.stringify([entry("guest"), entry("shared", "completed")]));
  const api = watchlistApi({ accountA: [entry("shared", "watching"), entry("server")] });
  const store = new WatchlistStore(storage, api.fetcher);

  assert.equal(await store.setActiveUser("accountA"), true);
  assert.deepEqual(store.getSnapshot().map((item) => [item.seriesId, item.status]), [
    ["shared", "watching"], ["server", "planned"], ["guest", "planned"],
  ]);
  assert.equal(storage.getItem(GUEST_WATCHLIST_KEY), null);
  const merge = api.calls.find((call) => call.method === "POST");
  assert.deepEqual((merge?.body as { entries: WatchlistEntry[] }).entries.map((item) => item.seriesId), ["guest"]);
});

test("account switching never exposes or uploads the previous account watchlist", async () => {
  const storage = new MemoryStorage();
  storage.setItem(GUEST_WATCHLIST_KEY, JSON.stringify([entry("guest")]));
  const api = watchlistApi({ accountA: [entry("a")], accountB: [entry("b")] });
  const store = new WatchlistStore(storage, api.fetcher);

  await store.setActiveUser("accountA");
  assert.deepEqual(store.getSnapshot().map((item) => item.seriesId), ["a", "guest"]);
  await store.setActiveUser("accountB");
  assert.deepEqual(store.getSnapshot().map((item) => item.seriesId), ["b"]);
  assert.deepEqual(api.calls.filter((call) => call.method === "POST").map((call) => call.userId), ["accountA"]);
  assert.ok(storage.getItem(accountWatchlistKey("accountA")));
  assert.ok(storage.getItem(accountWatchlistKey("accountB")));
});

test("logout immediately returns to isolated guest state", async () => {
  const storage = new MemoryStorage();
  const api = watchlistApi({ accountA: [entry("a")] });
  const store = new WatchlistStore(storage, api.fetcher);

  await store.setActiveUser("accountA");
  await store.setActiveUser(null);
  assert.deepEqual(store.getSnapshot(), []);
  store.add({ seriesId: "guest", slug: "guest", title: "Guest" });
  assert.deepEqual(store.getSnapshot().map((item) => item.seriesId), ["guest"]);
  assert.deepEqual(JSON.parse(storage.getItem(accountWatchlistKey("accountA")) ?? "[]").map((item: WatchlistEntry) => item.seriesId), ["a"]);
});

test("failed synchronization leaves guest entries intact and account data isolated", async () => {
  const storage = new MemoryStorage();
  storage.setItem(GUEST_WATCHLIST_KEY, JSON.stringify([entry("guest")]));
  const failingFetch: typeof fetch = async () => Response.json({ error: "unavailable" }, { status: 503 });
  const store = new WatchlistStore(storage, failingFetch);

  assert.equal(await store.setActiveUser("accountA"), false);
  assert.deepEqual(JSON.parse(storage.getItem(GUEST_WATCHLIST_KEY) ?? "[]").map((item: WatchlistEntry) => item.seriesId), ["guest"]);
  assert.equal(storage.getItem(accountWatchlistKey("accountA")), null);
});

test("a completed merge is not re-attributed if confirmation fails during logout", async () => {
  const storage = new MemoryStorage();
  storage.setItem(GUEST_WATCHLIST_KEY, JSON.stringify([entry("guest")]));
  let accountARequests = 0;
  const calls: string[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const userId = new Headers(init?.headers).get("x-watchlist-user-id") ?? "";
    calls.push(`${userId}:${init?.method ?? "GET"}:${String(input)}`);
    if (userId === "accountA") {
      accountARequests += 1;
      if (accountARequests === 1) return Response.json({ entries: [] });
      if (accountARequests === 2) return Response.json({ ok: true }, { status: 201 });
      return Response.json({ error: "session expired" }, { status: 401 });
    }
    return Response.json({ entries: [] });
  };
  const store = new WatchlistStore(storage, fetcher);

  assert.equal(await store.setActiveUser("accountA"), false);
  assert.equal(storage.getItem(GUEST_WATCHLIST_KEY), null);
  assert.deepEqual(JSON.parse(storage.getItem(accountWatchlistKey("accountA")) ?? "[]").map((item: WatchlistEntry) => item.seriesId), ["guest"]);
  await store.setActiveUser("accountB");
  assert.equal(calls.some((call) => call.startsWith("accountB:POST")), false);
});

test("storage events invalidate another tab without mixing account scopes", async () => {
  const storage = new MemoryStorage();
  const api = watchlistApi({});
  const firstTab = new WatchlistStore(storage, api.fetcher);
  const secondTab = new WatchlistStore(storage, api.fetcher);

  firstTab.add({ seriesId: "guest", slug: "guest", title: "Guest" });
  secondTab.handleStorageChange(GUEST_WATCHLIST_KEY);
  assert.deepEqual(secondTab.getSnapshot().map((item) => item.seriesId), ["guest"]);

  await firstTab.setActiveUser("accountA");
  secondTab.handleStorageChange(GUEST_WATCHLIST_KEY);
  await secondTab.setActiveUser("accountB");
  firstTab.add({ seriesId: "a", slug: "a", title: "A" });
  secondTab.handleStorageChange(accountWatchlistKey("accountA"));
  assert.deepEqual(secondTab.getSnapshot(), []);
});

test("series and movies with the same id remain separate watchlist entries", () => {
  const storage = new MemoryStorage();
  const api = watchlistApi({});
  const store = new WatchlistStore(storage, api.fetcher);

  store.add({ entityType: "series", entityId: "42", seriesId: "42", slug: "show", title: "Show" });
  store.add({ entityType: "movie", entityId: "42", slug: "film", title: "Film" });

  assert.deepEqual(store.getSnapshot().map(watchlistIdentity).sort(), ["movie:42", "series:42"]);
});

function deferredMutationApi(initial: Record<string, WatchlistEntry[]>) {
  const pending: { method: string; userId: string; respond: (ok: boolean) => void }[] = [];
  const fetcher: typeof fetch = async (_input, init) => {
    const method = init?.method ?? "GET";
    const userId = new Headers(init?.headers).get("x-watchlist-user-id") ?? "";
    if (method === "GET") return Response.json({ entries: initial[userId] ?? [] });
    return new Promise<Response>((resolve) => {
      pending.push({
        method,
        userId,
        respond: (ok) => resolve(Response.json({ ok }, { status: ok ? 200 : 503 })),
      });
    });
  };
  return { fetcher, pending };
}

const flushResponses = () => new Promise<void>((resolve) => setImmediate(resolve));

function snapshotEntries(entries: WatchlistEntry[]) {
  return entries.map((item) => [watchlistIdentity(item), item.status]);
}

function assertAccountSnapshot(store: WatchlistStore, storage: MemoryStorage, userId: string, expected: string[][]) {
  assert.deepEqual(snapshotEntries(store.getSnapshot()), expected);
  assert.deepEqual(snapshotEntries(JSON.parse(storage.getItem(accountWatchlistKey(userId)) ?? "[]")), expected);
}

for (const method of ["POST", "PATCH", "DELETE"] as const) {
  for (const success of [false, true]) {
    test(`${method} ${success ? "success" : "rollback"} preserves later unrelated successful writes`, async () => {
      const storage = new MemoryStorage();
      const api = deferredMutationApi({ accountA: [entry("a"), entry("d")] });
      const store = new WatchlistStore(storage, api.fetcher);
      await store.setActiveUser("accountA");

      if (method === "POST") store.add({ seriesId: "c", slug: "c", title: "C" });
      if (method === "PATCH") store.setStatus("a", "completed");
      if (method === "DELETE") store.remove("a");
      store.add({ seriesId: "b", slug: "b", title: "B" });
      assert.deepEqual(api.pending.map((request) => request.method), [method, "POST"]);
      api.pending[1].respond(true);
      await flushResponses();
      api.pending[0].respond(success);
      await flushResponses();

      const first = method === "DELETE" && success ? [] : [["series:a", method === "PATCH" && success ? "completed" : "planned"]];
      const added = method === "POST" && success ? [["series:c", "planned"]] : [];
      assertAccountSnapshot(store, storage, "accountA", [...first, ["series:d", "planned"], ...added, ["series:b", "planned"]]);
    });
  }
}

test("an older failed status update cannot undo the same status saved by a newer request", async () => {
  const storage = new MemoryStorage();
  const api = deferredMutationApi({ accountA: [entry("a")] });
  const store = new WatchlistStore(storage, api.fetcher);
  await store.setActiveUser("accountA");
  store.setStatus("a", "completed");
  store.setStatus("a", "completed");
  api.pending[1].respond(true);
  await flushResponses();
  api.pending[0].respond(false);
  await flushResponses();
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "completed"]]);
});

test("an old failed removal does not overwrite a later successful removal of the same entry", async () => {
  const storage = new MemoryStorage();
  const api = deferredMutationApi({ accountA: [entry("a")] });
  const store = new WatchlistStore(storage, api.fetcher);
  await store.setActiveUser("accountA");
  store.remove("a");
  store.add({ seriesId: "a", slug: "a", title: "A" });
  store.remove("a");
  api.pending[1].respond(true);
  api.pending[2].respond(true);
  await flushResponses();
  api.pending[0].respond(false);
  await flushResponses();
  assertAccountSnapshot(store, storage, "accountA", []);
});

test("rollback is scoped to the original account and series/movie identity", async () => {
  const storage = new MemoryStorage();
  const api = deferredMutationApi({ accountA: [entry("42")], accountB: [entry("b")] });
  const store = new WatchlistStore(storage, api.fetcher);
  await store.setActiveUser("accountA");
  store.setStatus("42", "completed");
  store.add({ entityType: "movie", entityId: "42", slug: "movie-42", title: "Movie 42" });
  api.pending[1].respond(true);
  await flushResponses();
  await store.setActiveUser("accountB");
  api.pending[0].respond(false);
  await flushResponses();

  assertAccountSnapshot(store, storage, "accountB", [["series:b", "planned"]]);
  assert.deepEqual(snapshotEntries(JSON.parse(storage.getItem(accountWatchlistKey("accountA")) ?? "[]")), [
    ["series:42", "planned"], ["movie:42", "planned"],
  ]);
});

for (const order of [[0, 1], [1, 0]]) {
  test(`two failed writes to the same entry roll back in response order ${order.join(",")}`, async () => {
    const storage = new MemoryStorage();
    const api = deferredMutationApi({ accountA: [entry("a"), entry("b")] });
    const store = new WatchlistStore(storage, api.fetcher);
    await store.setActiveUser("accountA");
    store.setStatus("a", "watching");
    store.setStatus("a", "completed");
    for (const index of order) {
      api.pending[index].respond(false);
      await flushResponses();
    }
    assertAccountSnapshot(store, storage, "accountA", [["series:a", "planned"], ["series:b", "planned"]]);
  });
}

function lateSyncApi() {
  const reads: { userId: string; respond: (entries: WatchlistEntry[]) => void }[] = [];
  const writes: { userId: string; method: string; path: string; body?: unknown; respond: (ok: boolean) => void }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const method = init?.method ?? "GET";
    const userId = new Headers(init?.headers).get("x-watchlist-user-id") ?? "";
    return new Promise<Response>((resolve) => {
      if (method === "GET") reads.push({ userId, respond: (entries) => resolve(Response.json({ entries })) });
      else writes.push({ userId, method, path: String(input), body: init?.body ? JSON.parse(String(init.body)) : undefined, respond: (ok) => resolve(Response.json({ ok }, { status: ok ? 200 : 503 })) });
    });
  };
  return { reads, writes, fetcher };
}

for (const method of ["POST", "PATCH", "DELETE"] as const) {
  test(`a stale initial GET does not undo a successful ${method} or unrelated server changes`, async () => {
    const storage = new MemoryStorage();
    storage.setItem(accountWatchlistKey("accountA"), JSON.stringify([entry("a"), entry("b")]));
    const api = lateSyncApi();
    const store = new WatchlistStore(storage, api.fetcher);
    const syncing = store.setActiveUser("accountA");
    if (method === "POST") store.add({ seriesId: "c", slug: "c", title: "C" });
    if (method === "PATCH") store.setStatus("a", "completed");
    if (method === "DELETE") store.remove("a");
    assert.equal(api.writes[0].method, method);
    api.writes[0].respond(true);
    await flushResponses();
    api.reads[0].respond([entry("a"), entry("b", "watching"), entry("remote")]);
    assert.equal(await syncing, true);
    assertAccountSnapshot(store, storage, "accountA", [
      ...(method === "DELETE" ? [] : [["series:a", method === "PATCH" ? "completed" : "planned"]]),
      ["series:b", "watching"], ["series:remote", "planned"],
      ...(method === "POST" ? [["series:c", "planned"]] : []),
    ]);
  });
}

for (const success of [false, true]) {
  test(`a stale GET preserves a pending status edit and its later ${success ? "success" : "rollback to server value"}`, async () => {
    const storage = new MemoryStorage();
    storage.setItem(accountWatchlistKey("accountA"), JSON.stringify([entry("a"), entry("b")]));
    const api = lateSyncApi();
    const store = new WatchlistStore(storage, api.fetcher);
    const syncing = store.setActiveUser("accountA");
    store.setStatus("a", "completed");
    api.reads[0].respond([entry("a", "watching"), entry("b", "watching"), entry("remote")]);
    assert.equal(await syncing, true);
    assertAccountSnapshot(store, storage, "accountA", [["series:a", "completed"], ["series:b", "watching"], ["series:remote", "planned"]]);
    api.writes[0].respond(success);
    await flushResponses();
    assertAccountSnapshot(store, storage, "accountA", [["series:a", success ? "completed" : "watching"], ["series:b", "watching"], ["series:remote", "planned"]]);
  });
}

test("a failed edit before GET leaves the returned server value authoritative", async () => {
  const storage = new MemoryStorage();
  storage.setItem(accountWatchlistKey("accountA"), JSON.stringify([entry("a")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  store.setStatus("a", "completed");
  api.writes[0].respond(false);
  await flushResponses();
  api.reads[0].respond([entry("a", "watching")]);
  assert.equal(await syncing, true);
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "watching"]]);
});

test("an older sync cannot replace the newest same-account activation after A→B→A", async () => {
  const storage = new MemoryStorage();
  storage.setItem(accountWatchlistKey("accountA"), JSON.stringify([entry("a")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const first = store.setActiveUser("accountA");
  const second = store.setActiveUser("accountB");
  const third = store.setActiveUser("accountA");
  store.setStatus("a", "completed");
  api.writes[0].respond(true);
  await flushResponses();
  api.reads[2].respond([entry("a"), entry("new")]);
  await third;
  api.reads[1].respond([entry("b")]);
  await second;
  api.reads[0].respond([entry("a"), entry("old")]);
  await first;
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "completed"], ["series:new", "planned"]]);
  assert.deepEqual(snapshotEntries(JSON.parse(storage.getItem(accountWatchlistKey("accountB")) ?? "[]")), [["series:b", "planned"]]);
});

test("an edit already pending at a new activation stays optimistic and can roll back", async () => {
  const storage = new MemoryStorage();
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const initial = store.setActiveUser("accountA");
  api.reads[0].respond([entry("a")]);
  await initial;
  store.setStatus("a", "completed");
  await store.setActiveUser(null);
  const next = store.setActiveUser("accountA");
  api.reads[1].respond([entry("a", "watching"), entry("remote")]);
  await next;
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "completed"], ["series:remote", "planned"]]);
  api.writes[0].respond(false);
  await flushResponses();
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "watching"], ["series:remote", "planned"]]);
});

for (const method of ["POST", "DELETE"] as const) {
  for (const success of [false, true]) {
    test(`a pending ${method} survives the sync snapshot and can ${success ? "succeed" : "roll back"}`, async () => {
      const storage = new MemoryStorage();
      storage.setItem(accountWatchlistKey("accountA"), JSON.stringify([entry("a"), entry("b")]));
      const api = lateSyncApi();
      const store = new WatchlistStore(storage, api.fetcher);
      const syncing = store.setActiveUser("accountA");
      if (method === "POST") store.add({ seriesId: "c", slug: "c", title: "C" });
      else store.remove("a");
      api.reads[0].respond([entry("a", "watching"), entry("b", "completed")]);
      await syncing;
      assertAccountSnapshot(store, storage, "accountA", [
        ...(method === "POST" ? [["series:a", "watching"]] : []),
        ["series:b", "completed"],
        ...(method === "POST" ? [["series:c", "planned"]] : []),
      ]);
      api.writes[0].respond(success);
      await flushResponses();
      assertAccountSnapshot(store, storage, "accountA", [
        ...(method === "POST" || !success ? [["series:a", "watching"]] : []),
        ["series:b", "completed"],
        ...(method === "POST" && success ? [["series:c", "planned"]] : []),
      ]);
    });
  }
}

for (const order of [[0, 1], [1, 0]]) {
  test(`two failed same-id status edits after a sync roll back to the server snapshot (${order.join(",")})`, async () => {
    const storage = new MemoryStorage();
    storage.setItem(accountWatchlistKey("accountA"), JSON.stringify([entry("a")]));
    const api = lateSyncApi();
    const store = new WatchlistStore(storage, api.fetcher);
    const syncing = store.setActiveUser("accountA");
    store.setStatus("a", "watching");
    store.setStatus("a", "completed");
    api.reads[0].respond([entry("a", "planned"), entry("remote")].map((item) => ({ ...item, title: "Server title" })));
    await syncing;
    assert.equal(store.getSnapshot()[0].title, "Server title");
    for (const i of order) {
      api.writes[i].respond(false);
      await flushResponses();
    }
    assertAccountSnapshot(store, storage, "accountA", [["series:a", "planned"], ["series:remote", "planned"]]);
    assert.equal(store.getSnapshot()[0].title, "Server title");
  });
}

test("a successful PATCH retains the latest server metadata for that item", async () => {
  const storage = new MemoryStorage();
  storage.setItem(accountWatchlistKey("accountA"), JSON.stringify([entry("a")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  store.setStatus("a", "completed");
  api.writes[0].respond(true);
  await flushResponses();
  api.reads[0].respond([{ ...entry("a"), title: "Updated server title" }]);
  await syncing;
  assert.equal(store.getSnapshot()[0].status, "completed");
  assert.equal(store.getSnapshot()[0].title, "Updated server title");
});

test("guest merge provisional and confirmation GET both preserve a concurrent local edit", async () => {
  const storage = new MemoryStorage();
  storage.setItem(GUEST_WATCHLIST_KEY, JSON.stringify([entry("guest")]));
  storage.setItem(accountWatchlistKey("accountA"), JSON.stringify([entry("a")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  api.reads[0].respond([entry("a")]);
  await flushResponses();
  assert.equal(api.writes[0].path, "/api/watchlist?merge=guest");
  store.setStatus("a", "completed");
  api.writes[0].respond(true);
  await flushResponses();
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "completed"], ["series:guest", "planned"]]);
  api.writes[1].respond(true);
  await flushResponses();
  api.reads[1].respond([entry("a"), entry("guest"), entry("remote")]);
  await syncing;
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "completed"], ["series:guest", "planned"], ["series:remote", "planned"]]);
  assert.equal(storage.getItem(GUEST_WATCHLIST_KEY), null);
});

test("an inactive account cannot initiate a new guest merge after its initial GET", async () => {
  const storage = new MemoryStorage();
  storage.setItem(GUEST_WATCHLIST_KEY, JSON.stringify([entry("guest")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const first = store.setActiveUser("accountA");
  const second = store.setActiveUser("accountB");
  api.reads[0].respond([]);
  assert.equal(await first, false);
  assert.equal(api.writes.length, 0);
  api.reads[1].respond([]);
  await flushResponses();
  assert.equal(api.writes[0].userId, "accountB");
  api.writes[0].respond(true);
  await flushResponses();
  api.reads[2].respond([entry("guest")]);
  assert.equal(await second, true);
  assertAccountSnapshot(store, storage, "accountB", [["series:guest", "planned"]]);
});

test("a successful local removal is not reinserted by the late guest merge", async () => {
  const storage = new MemoryStorage();
  storage.setItem(accountWatchlistKey("accountA"), JSON.stringify([entry("a"), entry("b")]));
  storage.setItem(GUEST_WATCHLIST_KEY, JSON.stringify([entry("a"), entry("guest")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  store.remove("a");
  api.writes[0].respond(true);
  await flushResponses();
  api.reads[0].respond([entry("b")]);
  await flushResponses();
  assert.equal(api.writes[1].path, "/api/watchlist?merge=guest");
  assert.deepEqual(snapshotEntries((api.writes[1].body as { entries: WatchlistEntry[] }).entries), [["series:guest", "planned"]]);
  api.writes[1].respond(true);
  await flushResponses();
  api.reads[1].respond([entry("b"), entry("guest")]);
  await syncing;
  assertAccountSnapshot(store, storage, "accountA", [["series:b", "planned"], ["series:guest", "planned"]]);
  assert.equal(storage.getItem(GUEST_WATCHLIST_KEY), null);
});

test("a confirmation GET started after a successful local edit is authoritative", async () => {
  const storage = new MemoryStorage();
  storage.setItem(GUEST_WATCHLIST_KEY, JSON.stringify([entry("guest")]));
  storage.setItem(accountWatchlistKey("accountA"), JSON.stringify([entry("a")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  api.reads[0].respond([entry("a")]);
  await flushResponses();
  store.setStatus("a", "completed");
  api.writes[1].respond(true);
  await flushResponses();
  api.writes[0].respond(true);
  await flushResponses();
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "completed"], ["series:guest", "planned"]]);
  api.reads[1].respond([entry("a", "watching"), entry("guest")]);
  await syncing;
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "watching"], ["series:guest", "planned"]]);
});

test("a pending successor after an earlier settled success rolls back to the confirmation GET", async () => {
  const storage = new MemoryStorage();
  storage.setItem(GUEST_WATCHLIST_KEY, JSON.stringify([entry("guest")]));
  storage.setItem(accountWatchlistKey("accountA"), JSON.stringify([entry("a")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  api.reads[0].respond([entry("a")]);
  await flushResponses();
  store.setStatus("a", "completed");
  store.setStatus("a", "planned");
  api.writes[1].respond(true);
  await flushResponses();
  api.writes[0].respond(true);
  await flushResponses();
  api.reads[1].respond([entry("a", "watching"), entry("guest")]);
  await syncing;
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "planned"], ["series:guest", "planned"]]);
  api.writes[2].respond(false);
  await flushResponses();
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "watching"], ["series:guest", "planned"]]);
});

for (const method of ["POST", "PATCH", "DELETE"] as const) {
  test(`a stale storage event cannot undo a successful ${method} during account sync`, async () => {
    const storage = new MemoryStorage();
    const key = accountWatchlistKey("accountA");
    storage.setItem(key, JSON.stringify([entry("a"), entry("b")]));
    const api = lateSyncApi();
    const store = new WatchlistStore(storage, api.fetcher);
    const syncing = store.setActiveUser("accountA");
    if (method === "POST") store.add({ seriesId: "c", slug: "c", title: "C" });
    if (method === "PATCH") store.setStatus("a", "completed");
    if (method === "DELETE") store.remove("a");
    api.writes[0].respond(true);
    await flushResponses();
    // A different tab wrote an unrelated entry from its stale whole-list cache.
    storage.setItem(key, JSON.stringify([entry("a"), entry("b"), entry("remote")]));
    store.handleStorageChange(key);
    // The server includes the unrelated tab's edit. For DELETE it even already
    // excludes the removed identity; the stale browser cache must not add it.
    api.reads[0].respond([
      ...(method === "DELETE" ? [] : [entry("a")]),
      entry("b", "watching"), entry("remote"),
    ]);
    await syncing;
    assertAccountSnapshot(store, storage, "accountA", [
      ...(method === "DELETE" ? [] : [["series:a", method === "PATCH" ? "completed" : "planned"]]),
      ["series:b", "watching"], ["series:remote", "planned"],
      ...(method === "POST" ? [["series:c", "planned"]] : []),
    ]);
  });
}

test("a pending DELETE remains a tombstone despite a stale storage event and restores server fields on failure", async () => {
  const storage = new MemoryStorage();
  const key = accountWatchlistKey("accountA");
  storage.setItem(key, JSON.stringify([entry("a"), entry("b")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  store.remove("a");
  storage.setItem(key, JSON.stringify([entry("a"), entry("b"), entry("remote")]));
  store.handleStorageChange(key);
  const serverA = { ...entry("a", "watching"), title: "New title", slug: "new-slug", posterUrl: "/new.jpg", publicId: "public-a" };
  api.reads[0].respond([serverA, entry("b"), entry("remote")]);
  await syncing;
  assertAccountSnapshot(store, storage, "accountA", [["series:b", "planned"], ["series:remote", "planned"]]);
  api.writes[0].respond(false);
  await flushResponses();
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "watching"], ["series:b", "planned"], ["series:remote", "planned"]]);
  assert.deepEqual(store.getSnapshot()[0], serverA);
  assert.deepEqual(JSON.parse(storage.getItem(key) ?? "[]")[0], serverA);
});

test("a failed DELETE after a successful PATCH restores new server metadata and the local status", async () => {
  const storage = new MemoryStorage();
  const key = accountWatchlistKey("accountA");
  storage.setItem(key, JSON.stringify([{ ...entry("a"), title: "Old title", slug: "old-slug", posterUrl: "/old.jpg" }, entry("b")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  store.setStatus("a", "completed");
  api.writes[0].respond(true);
  await flushResponses();
  store.remove("a");
  const serverA = { ...entry("a"), title: "New title", slug: "new-slug", posterUrl: "/new.jpg", publicId: "public-a" };
  api.reads[0].respond([serverA, entry("b"), entry("remote")]);
  await syncing;
  assertAccountSnapshot(store, storage, "accountA", [["series:b", "planned"], ["series:remote", "planned"]]);
  api.writes[1].respond(false);
  await flushResponses();
  const expected = { ...serverA, status: "completed" };
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "completed"], ["series:b", "planned"], ["series:remote", "planned"]]);
  assert.deepEqual(store.getSnapshot()[0], expected);
  assert.deepEqual(JSON.parse(storage.getItem(key) ?? "[]")[0], expected);
});

test("a stale storage event cannot reinsert a locally removed guest entry during merge", async () => {
  const storage = new MemoryStorage();
  const key = accountWatchlistKey("accountA");
  storage.setItem(key, JSON.stringify([entry("a"), entry("b")]));
  storage.setItem(GUEST_WATCHLIST_KEY, JSON.stringify([entry("a"), entry("guest")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  store.remove("a");
  api.writes[0].respond(true);
  await flushResponses();
  storage.setItem(key, JSON.stringify([entry("a"), entry("b"), entry("remote")]));
  store.handleStorageChange(key);
  api.reads[0].respond([entry("b"), entry("remote")]);
  await flushResponses();
  assert.deepEqual(snapshotEntries((api.writes[1].body as { entries: WatchlistEntry[] }).entries), [["series:guest", "planned"]]);
  api.writes[1].respond(true);
  await flushResponses();
  api.reads[1].respond([entry("b"), entry("remote"), entry("guest")]);
  await syncing;
  assertAccountSnapshot(store, storage, "accountA", [["series:b", "planned"], ["series:remote", "planned"], ["series:guest", "planned"]]);
});

for (const failureBeforeRead of [false, true]) {
  test(`a successor PATCH rejects stale cross-tab rollback state when failure is ${failureBeforeRead ? "before" : "after"} the GET`, async () => {
    const storage = new MemoryStorage();
    const key = accountWatchlistKey("accountA");
    storage.setItem(key, JSON.stringify([entry("a"), entry("b")]));
    const api = lateSyncApi();
    const store = new WatchlistStore(storage, api.fetcher);
    const syncing = store.setActiveUser("accountA");
    store.setStatus("a", "completed");
    api.writes[0].respond(true);
    await flushResponses();
    storage.setItem(key, JSON.stringify([entry("a"), entry("b"), entry("remote")]));
    store.handleStorageChange(key);
    store.setStatus("a", "watching");
    if (failureBeforeRead) {
      api.writes[1].respond(false);
      await flushResponses();
      assertAccountSnapshot(store, storage, "accountA", [["series:a", "completed"], ["series:b", "planned"], ["series:remote", "planned"]]);
    }
    const serverA = { ...entry("a", "completed"), title: "Fresh title", publicId: "public-a" };
    api.reads[0].respond([serverA, entry("b", "watching"), entry("remote")]);
    await syncing;
    if (!failureBeforeRead) {
      assertAccountSnapshot(store, storage, "accountA", [["series:a", "watching"], ["series:b", "watching"], ["series:remote", "planned"]]);
      api.writes[1].respond(false);
      await flushResponses();
    }
    assertAccountSnapshot(store, storage, "accountA", [["series:a", "completed"], ["series:b", "watching"], ["series:remote", "planned"]]);
    assert.deepEqual(store.getSnapshot()[0], serverA);
    assert.deepEqual(JSON.parse(storage.getItem(key) ?? "[]")[0], serverA);
  });
}

test("a failed removal after a successful add restores the added entry, not stale storage or server metadata", async () => {
  const storage = new MemoryStorage();
  const key = accountWatchlistKey("accountA");
  storage.setItem(key, JSON.stringify([entry("a")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  store.add({ seriesId: "a", slug: "new-local-slug", title: "New local title", publicId: "local-public" }, "completed");
  const added = store.getSnapshot()[0];
  api.writes[0].respond(true);
  await flushResponses();
  storage.setItem(key, JSON.stringify([entry("a"), entry("remote")]));
  store.handleStorageChange(key);
  store.remove("a");
  api.reads[0].respond([{ ...entry("a"), title: "Old server title" }, entry("remote")]);
  await syncing;
  assertAccountSnapshot(store, storage, "accountA", [["series:remote", "planned"]]);
  api.writes[1].respond(false);
  await flushResponses();
  assert.deepEqual(store.getSnapshot().find((item) => item.seriesId === "a"), added);
  assert.deepEqual(JSON.parse(storage.getItem(key) ?? "[]").find((item: WatchlistEntry) => item.seriesId === "a"), added);
});

test("a failed addition after a successful removal restores the removal tombstone despite stale storage", async () => {
  const storage = new MemoryStorage();
  const key = accountWatchlistKey("accountA");
  storage.setItem(key, JSON.stringify([entry("a"), entry("b")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  store.remove("a");
  api.writes[0].respond(true);
  await flushResponses();
  storage.setItem(key, JSON.stringify([entry("a"), entry("b"), entry("remote")]));
  store.handleStorageChange(key);
  store.add({ seriesId: "a", slug: "readd", title: "Re-add" });
  api.reads[0].respond([entry("b"), entry("remote")]);
  await syncing;
  assertAccountSnapshot(store, storage, "accountA", [["series:b", "planned"], ["series:remote", "planned"], ["series:a", "planned"]]);
  api.writes[1].respond(false);
  await flushResponses();
  assertAccountSnapshot(store, storage, "accountA", [["series:b", "planned"], ["series:remote", "planned"]]);
});

test("a failed status edit before the GET cannot revive an earlier successful removal", async () => {
  const storage = new MemoryStorage();
  const key = accountWatchlistKey("accountA");
  storage.setItem(key, JSON.stringify([entry("a"), entry("b")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  store.remove("a");
  api.writes[0].respond(true);
  await flushResponses();
  storage.setItem(key, JSON.stringify([entry("a"), entry("b"), entry("remote")]));
  store.handleStorageChange(key);
  store.setStatus("a", "watching");
  api.writes[1].respond(false);
  await flushResponses();
  assertAccountSnapshot(store, storage, "accountA", [["series:b", "planned"], ["series:remote", "planned"]]);
  api.reads[0].respond([entry("b"), entry("remote")]);
  await syncing;
  assertAccountSnapshot(store, storage, "accountA", [["series:b", "planned"], ["series:remote", "planned"]]);
});

for (const secondSuccess of [false, true]) {
  for (const thirdSuccess of [false, true]) {
    for (const order of [[1, 2], [2, 1]]) {
      test(`journal rollback after stale storage preserves ordered local results (${secondSuccess},${thirdSuccess}; ${order.join(",")})`, async () => {
        const storage = new MemoryStorage();
        const key = accountWatchlistKey("accountA");
        storage.setItem(key, JSON.stringify([entry("a"), entry("b")]));
        const api = lateSyncApi();
        const store = new WatchlistStore(storage, api.fetcher);
        const syncing = store.setActiveUser("accountA");
        store.setStatus("a", "completed");
        api.writes[0].respond(true);
        await flushResponses();
        storage.setItem(key, JSON.stringify([entry("a"), entry("b"), entry("remote")]));
        store.handleStorageChange(key);
        store.setStatus("a", "watching");
        storage.setItem(key, JSON.stringify([entry("a"), entry("b"), entry("remote")]));
        store.handleStorageChange(key);
        store.setStatus("a", "planned");
        const serverA = { ...entry("a"), publicId: "canonical-id", title: "Fresh title" };
        api.reads[0].respond([serverA, entry("b", "watching"), entry("remote")]);
        await syncing;
        assertAccountSnapshot(store, storage, "accountA", [["series:a", "planned"], ["series:b", "watching"], ["series:remote", "planned"]]);
        for (const i of order) {
          api.writes[i].respond(i === 1 ? secondSuccess : thirdSuccess);
          await flushResponses();
        }
        const finalStatus = thirdSuccess ? "planned" : secondSuccess ? "watching" : "completed";
        assertAccountSnapshot(store, storage, "accountA", [["series:a", finalStatus], ["series:b", "watching"], ["series:remote", "planned"]]);
        assert.deepEqual(store.getSnapshot()[0], { ...serverA, status: finalStatus });
        assert.deepEqual(JSON.parse(storage.getItem(key) ?? "[]")[0], { ...serverA, status: finalStatus });
      });
    }
  }
}

for (const firstSuccess of [false, true]) {
  test(`a GET re-registers a pending predecessor after its successor fails against invalidated storage (${firstSuccess ? "success" : "failure"})`, async () => {
    const storage = new MemoryStorage();
    const key = accountWatchlistKey("accountA");
    storage.setItem(key, JSON.stringify([entry("a"), entry("b")]));
    const api = lateSyncApi();
    const store = new WatchlistStore(storage, api.fetcher);
    const syncing = store.setActiveUser("accountA");
    store.setStatus("a", "watching");
    store.setStatus("a", "completed");
    storage.setItem(key, JSON.stringify([entry("a"), entry("b"), entry("remote")]));
    store.handleStorageChange(key);
    api.writes[1].respond(false);
    await flushResponses();
    api.reads[0].respond([entry("a"), entry("b", "watching"), entry("remote")]);
    await syncing;
    assertAccountSnapshot(store, storage, "accountA", [["series:a", "watching"], ["series:b", "watching"], ["series:remote", "planned"]]);
    api.writes[0].respond(firstSuccess);
    await flushResponses();
    assertAccountSnapshot(store, storage, "accountA", [["series:a", firstSuccess ? "watching" : "planned"], ["series:b", "watching"], ["series:remote", "planned"]]);
  });
}

for (const firstOperation of ["add", "remove"] as const) {
  test(`a replayed pending ${firstOperation} can still roll back after a stale-cache successor fails`, async () => {
    const storage = new MemoryStorage();
    const key = accountWatchlistKey("accountA");
    const initial = firstOperation === "add" ? [entry("b")] : [entry("a"), entry("b")];
    storage.setItem(key, JSON.stringify(initial));
    const api = lateSyncApi();
    const store = new WatchlistStore(storage, api.fetcher);
    const syncing = store.setActiveUser("accountA");
    if (firstOperation === "add") {
      store.add({ seriesId: "a", slug: "new-a", title: "New A" });
      store.setStatus("a", "completed");
    } else {
      store.remove("a");
      store.add({ seriesId: "a", slug: "new-a", title: "New A" });
    }
    storage.setItem(key, JSON.stringify([...initial, entry("remote")]));
    store.handleStorageChange(key);
    api.writes[1].respond(false);
    await flushResponses();
    api.reads[0].respond([...initial, entry("remote")]);
    await syncing;
    const interim = firstOperation === "add" ? [["series:b", "planned"], ["series:remote", "planned"], ["series:a", "planned"]] : [["series:b", "planned"], ["series:remote", "planned"]];
    assertAccountSnapshot(store, storage, "accountA", interim);
    api.writes[0].respond(false);
    await flushResponses();
    const final = firstOperation === "add" ? [["series:b", "planned"], ["series:remote", "planned"]] : [["series:a", "planned"], ["series:b", "planned"], ["series:remote", "planned"]];
    assertAccountSnapshot(store, storage, "accountA", final);
  });
}

test("a later successful PATCH supersedes an earlier pending PATCH when a GET replays the journal", async () => {
  const storage = new MemoryStorage();
  const key = accountWatchlistKey("accountA");
  storage.setItem(key, JSON.stringify([entry("a")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  store.setStatus("a", "watching");
  store.setStatus("a", "completed");
  api.writes[1].respond(true);
  await flushResponses();
  storage.setItem(key, JSON.stringify([entry("a"), entry("remote")]));
  store.handleStorageChange(key);
  api.reads[0].respond([entry("a"), entry("remote")]);
  await syncing;
  api.writes[0].respond(false);
  await flushResponses();
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "completed"], ["series:remote", "planned"]]);
});

test("a guest confirmation GET still tracks a pending predecessor restored by the provisional replay", async () => {
  const storage = new MemoryStorage();
  const key = accountWatchlistKey("accountA");
  storage.setItem(key, JSON.stringify([entry("a")]));
  storage.setItem(GUEST_WATCHLIST_KEY, JSON.stringify([entry("guest")]));
  const api = lateSyncApi();
  const store = new WatchlistStore(storage, api.fetcher);
  const syncing = store.setActiveUser("accountA");
  store.setStatus("a", "watching");
  store.setStatus("a", "completed");
  storage.setItem(key, JSON.stringify([entry("a"), entry("remote")]));
  store.handleStorageChange(key);
  api.writes[1].respond(false);
  await flushResponses();
  api.reads[0].respond([entry("a"), entry("remote")]);
  await flushResponses();
  assert.equal(api.writes[2].path, "/api/watchlist?merge=guest");
  api.writes[2].respond(true);
  await flushResponses();
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "watching"], ["series:remote", "planned"], ["series:guest", "planned"]]);
  api.reads[1].respond([entry("a"), entry("remote"), entry("guest")]);
  await syncing;
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "watching"], ["series:remote", "planned"], ["series:guest", "planned"]]);
  api.writes[0].respond(false);
  await flushResponses();
  assertAccountSnapshot(store, storage, "accountA", [["series:a", "planned"], ["series:remote", "planned"], ["series:guest", "planned"]]);
});

for (const format of ["canonical-series", "legacy-series", "movie", "reordered-fields"] as const) {
  test(`a failed PATCH can roll back through an unrelated storage event (${format})`, async () => {
    const storage = new MemoryStorage();
    const key = accountWatchlistKey("accountA");
    const type = format === "movie" ? "movie" : "series";
    const serverA: WatchlistEntry = format === "legacy-series" ?
      { ...entry("a"), title: "Server title", publicId: "public-a" } :
      { entityType: type, entityId: "a", slug: "a", title: "Server title", publicId: "public-a", status: "planned", addedAt: 1 };
    storage.setItem(key, JSON.stringify([serverA]));
    const api = lateSyncApi();
    const store = new WatchlistStore(storage, api.fetcher);
    const syncing = store.setActiveUser("accountA");
    store.setStatus("a", "watching", type);
    api.reads[0].respond([serverA]);
    await syncing;
    const optimistic = JSON.parse(storage.getItem(key) ?? "[]")[0] as WatchlistEntry;
    const copied = format === "reordered-fields" ?
      Object.fromEntries(Object.entries(optimistic).reverse()) : optimistic;
    storage.setItem(key, JSON.stringify([copied, entry("remote")]));
    store.handleStorageChange(key);
    api.writes[0].respond(false);
    await flushResponses();
    assertAccountSnapshot(store, storage, "accountA", [[`${type}:a`, "planned"], ["series:remote", "planned"]]);
    assert.equal(store.getSnapshot()[0].publicId, "public-a");
    assert.equal(store.getSnapshot()[0].title, "Server title");
  });
}

for (const changedField of ["status", "title", "publicId"] as const) {
  test(`canonical rollback comparison still protects a real cross-tab same-item ${changedField} change`, async () => {
    const storage = new MemoryStorage();
    const key = accountWatchlistKey("accountA");
    const serverA: WatchlistEntry = { entityType: "series", entityId: "a", slug: "a", title: "Server title", publicId: "public-a", status: "planned", addedAt: 1 };
    storage.setItem(key, JSON.stringify([serverA]));
    const api = lateSyncApi();
    const store = new WatchlistStore(storage, api.fetcher);
    const syncing = store.setActiveUser("accountA");
    store.setStatus("a", "watching");
    api.reads[0].respond([serverA]);
    await syncing;
    const optimistic = JSON.parse(storage.getItem(key) ?? "[]")[0] as WatchlistEntry;
    const changed = { ...optimistic, [changedField]: changedField === "status" ? "completed" : "New remote value" };
    storage.setItem(key, JSON.stringify([changed, entry("remote")]));
    store.handleStorageChange(key);
    api.writes[0].respond(false);
    await flushResponses();
    assert.equal(store.getSnapshot()[0][changedField], changed[changedField]);
    assert.equal(JSON.parse(storage.getItem(key) ?? "[]")[0][changedField], changed[changedField]);
    assert.equal(store.getSnapshot()[1].seriesId, "remote");
  });
}

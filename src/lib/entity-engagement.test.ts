import assert from "node:assert/strict";
import test from "node:test";

import type { EngagementSummary } from "@/lib/analytics";
import { toggleLike } from "@/lib/entity-engagement";

function harness(fetcher: typeof fetch) {
  const pending: boolean[] = [];
  const summaries: EngagementSummary[] = [];
  let unauthorized = 0;
  return {
    pending,
    summaries,
    get unauthorized() { return unauthorized; },
    run: () => toggleLike({
      entityType: "movie",
      entityId: "1",
      publicId: "abc",
      fetcher,
      onPendingChange: (value) => pending.push(value),
      onSummary: (summary) => summaries.push(summary),
      onUnauthorized: () => { unauthorized += 1; },
    }),
  };
}

const liked: EngagementSummary = { views: 3, likes: 1, liked: true };

test("a rejected request re-enables the button and a retry can succeed", async () => {
  let attempts = 0;
  const fetcher = (async () => {
    attempts += 1;
    if (attempts === 1) throw new TypeError("offline");
    return { status: 200, ok: true, json: async () => liked };
  }) as unknown as typeof fetch;
  const h = harness(fetcher);

  await h.run();
  assert.deepEqual(h.pending, [true, false]);
  assert.deepEqual(h.summaries, []);

  await h.run();
  assert.deepEqual(h.pending, [true, false, true, false]);
  assert.deepEqual(h.summaries, [liked]);
});

test("invalid JSON on a 200 re-enables the button without changing the summary", async () => {
  const fetcher = (async () => ({
    status: 200,
    ok: true,
    json: async () => { throw new SyntaxError("not json"); },
  })) as unknown as typeof fetch;
  const h = harness(fetcher);

  await h.run();
  assert.deepEqual(h.pending, [true, false]);
  assert.deepEqual(h.summaries, []);
});

test("401 still redirects to login and non-2xx is still ignored, both re-enabling", async () => {
  for (const status of [401, 503]) {
    const fetcher = (async () => ({
      status,
      ok: false,
      json: async () => liked,
    })) as unknown as typeof fetch;
    const h = harness(fetcher);

    await h.run();
    assert.deepEqual(h.pending, [true, false]);
    assert.deepEqual(h.summaries, []);
    assert.equal(h.unauthorized, status === 401 ? 1 : 0);
  }
});

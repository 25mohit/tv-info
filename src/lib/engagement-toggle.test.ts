import assert from "node:assert/strict";
import test from "node:test";

import { createEngagementUpdates, requestToggleLike } from "./engagement-toggle";

const liked = { views: 1, likes: 1, liked: true };
const unliked = { views: 1, likes: 0, liked: false };

test("a late view or fallback cannot undo a successful Like or Unlike", () => {
  for (const [older, newer] of [[unliked, liked], [liked, unliked]]) {
    const applied: typeof liked[] = [];
    const updates = createEngagementUpdates((summary) => applied.push(summary));
    const applyView = updates.beginView();
    updates.applyToggle(newer);
    applyView(older);
    assert.deepEqual(applied, [newer]);
  }
});

test("a view can load before a toggle and a later view can refresh the summary", () => {
  const applied: typeof liked[] = [];
  const updates = createEngagementUpdates((summary) => applied.push(summary));
  const applyView = updates.beginView();
  applyView(unliked);
  updates.applyToggle(liked);
  const refresh = updates.beginView();
  refresh(unliked);
  assert.deepEqual(applied, [unliked, liked, unliked]);
});

function response({
  status = 200,
  summary = { views: 1, likes: 1, liked: true },
  invalidJson = false,
} = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => {
      if (invalidJson) {
        throw new SyntaxError("Unexpected token in JSON");
      }
      return summary;
    },
  };
}

test("a rejected request leaves the summary unchanged and a retry can update it", async () => {
  let summary = { views: 1, likes: 0, liked: false };

  const failed = await requestToggleLike(async () => {
    throw new TypeError("Failed to fetch");
  });
  assert.deepEqual(failed, { outcome: "unchanged" });
  assert.equal(summary.liked, false);

  const retried = await requestToggleLike(async () => response());
  assert.equal(retried.outcome, "updated");
  if (retried.outcome === "updated") {
    summary = retried.summary;
  }
  assert.equal(summary.liked, true);
});

test("invalid JSON on a 200 response leaves the summary unchanged", async () => {
  const result = await requestToggleLike(async () =>
    response({ invalidJson: true }),
  );
  assert.deepEqual(result, { outcome: "unchanged" });
});

test("401 reports unauthorized and other non-2xx responses stay unchanged", async () => {
  assert.deepEqual(
    await requestToggleLike(async () => response({ status: 401 })),
    { outcome: "unauthorized" },
  );
  assert.deepEqual(
    await requestToggleLike(async () => response({ status: 503 })),
    { outcome: "unchanged" },
  );
});

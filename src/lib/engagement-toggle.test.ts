import assert from "node:assert/strict";
import test from "node:test";

import { requestToggleLike } from "./engagement-toggle";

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

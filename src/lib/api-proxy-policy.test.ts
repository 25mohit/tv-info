import assert from "node:assert/strict";
import test from "node:test";

import { proxyPolicy } from "./api-proxy-policy";

test("allows the documented public and personalized route contracts", () => {
  assert.equal(proxyPolicy(["catalog"], "GET").allowed, true);
  assert.equal(proxyPolicy(["search", "people"], "GET").allowed, true);
  assert.equal(proxyPolicy(["watchlist"], "PATCH").allowed, true);
  assert.equal(proxyPolicy(["engagement"], "POST").allowed, true);
  assert.equal(proxyPolicy(["analytics", "view"], "POST").allowed, true);
  assert.equal(proxyPolicy(["admin", "entities", "series"], "DELETE").allowed, true);
  assert.equal(proxyPolicy(["auth", "callback", "google"], "GET").allowed, true);
  assert.equal(proxyPolicy(["webhooks", "ses"], "POST").allowed, true);
  assert.equal(proxyPolicy(["health"], "HEAD").allowed, true);
});

test("rejects unknown paths and invalid methods before proxying", () => {
  assert.deepEqual(proxyPolicy(["data", "series"], "POST"), {
    allowed: false,
    status: 404,
    sensitive: true,
  });
  const analyticsGet = proxyPolicy(["analytics", "view"], "GET");
  assert.equal(analyticsGet.allowed, false);
  assert.equal(analyticsGet.status, 405);
  assert.match(analyticsGet.allow ?? "", /POST/);
  assert.equal(proxyPolicy(["auth", "get-session"], "PATCH").status, 405);
});

test("only catalog and search responses may retain public cache headers", () => {
  assert.equal(proxyPolicy(["catalog"], "GET").sensitive, false);
  assert.equal(proxyPolicy(["search"], "GET").sensitive, false);
  assert.equal(proxyPolicy(["watchlist"], "GET").sensitive, true);
  assert.equal(proxyPolicy(["auth", "get-session"], "GET").sensitive, true);
});

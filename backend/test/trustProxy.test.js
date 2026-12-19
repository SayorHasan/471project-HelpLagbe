import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import app from "../src/app.js";
import { createLoginLimiter } from "../src/middleware/rateLimiters.js";
import { getTrustedProxyHops } from "../src/utils/trustProxy.js";

// Sends login attempts with the given X-Forwarded-For values to a small app
// that uses the real login limiter, and returns the response statuses.
const sendLogins = async (hops, forwardedFor) => {
  const testApp = express();
  testApp.set("trust proxy", hops);
  testApp.post("/login", createLoginLimiter(), (_req, res) => res.sendStatus(200));
  const server = testApp.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));

  try {
    const statuses = [];
    for (const address of forwardedFor) {
      const response = await fetch(
        `http://127.0.0.1:${server.address().port}/login`,
        { method: "POST", headers: { "x-forwarded-for": address } }
      );
      await response.text();
      statuses.push(response.status);
    }
    return statuses;
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
};

test("trusted proxy count defaults to 1 only in production", () => {
  assert.equal(getTrustedProxyHops({}), 0);
  assert.equal(getTrustedProxyHops({ NODE_ENV: "production" }), 1);
  assert.equal(
    getTrustedProxyHops({ NODE_ENV: "production", TRUST_PROXY_HOPS: "0" }),
    0
  );
  assert.equal(getTrustedProxyHops({ TRUST_PROXY_HOPS: "2" }), 2);
  for (const value of ["true", "-1", "1.5"]) {
    assert.throws(() => getTrustedProxyHops({ TRUST_PROXY_HOPS: value }));
  }
});

test("the app uses the configured trusted proxy count", () => {
  assert.equal(app.get("trust proxy"), getTrustedProxyHops());
});

test("different visitors behind one proxy have separate login limits", async () => {
  const visitors = Array.from({ length: 10 }, (_, i) => `203.0.113.${i + 1}`);
  const statuses = await sendLogins(1, visitors);
  assert.ok(statuses.every((status) => status === 200));
});

test("one visitor is still blocked after 8 attempts, even with a faked IP", async () => {
  // The proxy appends the real IP last; the first value is made up by the visitor.
  const attempts = Array.from(
    { length: 9 },
    (_, i) => `198.51.100.${i + 1}, 203.0.113.50`
  );
  const statuses = await sendLogins(1, attempts);
  assert.deepEqual(statuses, [...Array(8).fill(200), 429]);
});

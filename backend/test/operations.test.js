import test from "node:test";
import assert from "node:assert/strict";
import { validSubscription } from "../src/services/push.js";
import { errorHandler } from "../src/middleware/errorMiddleware.js";

test("push subscription URLs must use supported HTTPS push hosts", () => {
  const keys = { p256dh:"a".repeat(87), auth:"a".repeat(22) };
  assert.equal(validSubscription({ endpoint:"https://fcm.googleapis.com/send/example",keys }),true);
  for (const endpoint of ["http://localhost", "https://example.com/send", "invalid"])
    assert.equal(validSubscription({endpoint,keys}),false);
  assert.equal(validSubscription({endpoint:"https://fcm.googleapis.com/send/example",keys:{}}),false);
});

test("server failures log a correlation ID without returning internal details", t => {
  const output = t.mock.method(console, "error", () => {});
  const response = { status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
  errorHandler(new Error("internal diagnostic"),{requestId:"request-test"},response);
  assert.equal(response.code,500);
  assert.deepEqual(JSON.parse(output.mock.calls[0].arguments[0]), {
    type:"http.error",requestId:"request-test",statusCode:500,errorName:"Error",
  });
  assert.equal(response.body.requestId,"request-test");
  assert.doesNotMatch(response.body.message,/internal diagnostic/);
});

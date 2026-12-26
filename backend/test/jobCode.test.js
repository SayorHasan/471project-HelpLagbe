import test from "node:test";
import assert from "node:assert/strict";
import { newCode, checkCode } from "../src/utils/jobCode.js";

test("customer code is time, booking and stage bound", () => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "isolated-test-only";
  try {
    const { value, record } = newCode("one", "in-progress", 0);
    assert.match(value, /^[0-9]{6}$/);
    assert.ok(checkCode(record, "one", "completed", value, 1));
    assert.ok(checkCode(record, "two", "in-progress", value, 1));
    assert.ok(checkCode(record, "one", "in-progress", value, 300000));
    assert.equal(checkCode(record, "one", "in-progress", value, 299999), null);
    for (let i = 1; i < 5; i++) assert.ok(checkCode(record, "one", "in-progress", "bad", 1));
    assert.equal(record.attempts, 5);
    assert.ok(checkCode(record, "one", "in-progress", value, 2));
  } finally {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  }
});

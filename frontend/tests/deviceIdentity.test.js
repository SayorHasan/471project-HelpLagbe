import assert from "node:assert/strict";
import test from "node:test";
import { getDeviceId } from "../src/utils/deviceIdentity.js";

test("the browser device token is persisted and reused", (t) => {
  const original = globalThis.localStorage;
  const data = new Map();
  globalThis.localStorage = { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) };
  t.after(() => { if (original === undefined) delete globalThis.localStorage; else globalThis.localStorage = original; });
  const token = getDeviceId();
  assert.match(token, /^[a-zA-Z0-9._:-]{1,128}$/);
  assert.equal(getDeviceId(), token);
  assert.equal(data.get("helplagbe:device-id"), token);
});

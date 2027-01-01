import test from "node:test";
import assert from "node:assert/strict";
import { apiBase, readSession } from "../src/services/apiBase.js";

test("Vercel login and CSRF share the current deployment's proxy", () => {
  for (const url of [undefined, "http://localhost:3000/api", "https://helplagbeproject.vercel.app/api", "https://helplagbe-backend.onrender.com/api"]) {
    assert.equal(apiBase(url, "helplagbe-preview.vercel.app"), "/api");
  }
});

test("development and custom API origins", () => {
  assert.equal(apiBase("https://helplagbeproject.vercel.app/", "helplagbeproject.vercel.app"), "/api");
  assert.equal(apiBase(undefined, "localhost"), "http://localhost:3000/api");
  assert.equal(apiBase("/api", "localhost"), "/api");
  assert.equal(apiBase(undefined, "example.org"), "/api");
  assert.equal(apiBase("https://api.example.org/api/api/", "example.org"), "https://api.example.org/api");
});

test("session bootstrap recovers from one network failure without retrying HTTP errors", async () => {
  let calls = 0;
  const result = await readSession(async () => {
    if (++calls === 1) throw { code: "ERR_NETWORK" };
    return "ready";
  });
  assert.equal(result, "ready");
  assert.equal(calls, 2);
  await assert.rejects(readSession(async () => { calls++; throw new Error("Forbidden"); }), /Forbidden/);
  assert.equal(calls, 3);
});

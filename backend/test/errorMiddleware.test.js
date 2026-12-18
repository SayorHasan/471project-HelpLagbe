import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import app from "../src/app.js";

let server;
let baseUrl;

before(async () => {
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");

    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    await new Promise((resolve) => server.close(resolve));
});

test("existing health endpoint still works", async () => {
    const response = await fetch(`${baseUrl}/api/health`);

    assert.equal(response.status, 200);
});

test("unknown endpoint returns JSON 404", async () => {
    const response = await fetch(`${baseUrl}/api/unknown`);
    const data = await response.json();

    assert.equal(response.status, 404);
    assert.equal(data.success, false);
    assert.equal(data.message, "API endpoint not found.");
});

test("invalid JSON returns a 400 error", async () => {
    const response = await fetch(`${baseUrl}/api/health`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{invalid"
    });

    const data = await response.json();

    assert.equal(response.status, 400);
    assert.equal(data.success, false);
    assert.equal(data.message, "Invalid JSON request body.");
});
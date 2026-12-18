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

test("liveness is healthy and echoes a safe request ID", async () => {
    const response = await fetch(`${baseUrl}/api/health/live`, {
        headers: { "X-Request-Id": "health-check-1" },
    });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-request-id"), "health-check-1");
    assert.equal(data.status, "alive");
});

test("readiness returns 503 while critical dependencies are unavailable", async () => {
    const response = await fetch(`${baseUrl}/api/health/ready`);
    const data = await response.json();

    assert.equal(response.status, 503);
    assert.equal(data.success, false);
    assert.equal(data.dependencies.database, false);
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

test("Stripe webhook is public and verifies its raw-body signature", async () => {
    const previousKey = process.env.STRIPE_SECRET_KEY;
    const previousWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    const previousConsoleWarn = console.warn;

    try {
        delete process.env.STRIPE_WEBHOOK_SECRET;
        const unconfigured = await fetch(`${baseUrl}/api/payments/webhook`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "checkout.session.completed" }),
        });
        assert.equal(unconfigured.status, 503);

        process.env.STRIPE_SECRET_KEY = "sk_test_webhook";
        process.env.STRIPE_WEBHOOK_SECRET = "whsec_webhook";
        console.warn = () => {};
        const invalidSignature = await fetch(`${baseUrl}/api/payments/webhook`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "stripe-signature": "invalid-signature",
            },
            body: JSON.stringify({ type: "checkout.session.completed" }),
        });
        const data = await invalidSignature.json();
        assert.equal(invalidSignature.status, 400);
        assert.equal(data.message, "Invalid Stripe webhook signature.");
    } finally {
        console.warn = previousConsoleWarn;
        if (previousKey === undefined) delete process.env.STRIPE_SECRET_KEY;
        else process.env.STRIPE_SECRET_KEY = previousKey;
        if (previousWebhookSecret === undefined) {
            delete process.env.STRIPE_WEBHOOK_SECRET;
        } else {
            process.env.STRIPE_WEBHOOK_SECRET = previousWebhookSecret;
        }
    }
});
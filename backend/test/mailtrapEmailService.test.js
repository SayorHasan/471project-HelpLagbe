import assert from "node:assert/strict";
import test from "node:test";
import {
  createMailtrapEmailService,
  deduplicateRecipients,
  isValidEmail,
  sendEmailSafely,
} from "../src/services/mailtrapEmailService.js";

test("validates recipient email addresses", () => {
  assert.equal(isValidEmail("customer@example.com"), true);
  assert.equal(isValidEmail("invalid-email"), false);
  assert.equal(isValidEmail(""), false);
});

test("deduplicates recipient email addresses", () => {
  assert.deepEqual(
    deduplicateRecipients([
      "Customer@example.com",
      "customer@example.com",
      "provider@example.com",
      "invalid",
    ]),
    ["Customer@example.com", "provider@example.com"]
  );
});

test("rejects missing Mailtrap configuration", async () => {
  const service = createMailtrapEmailService({
    env: {},
    client: { send: async () => ({}) },
  });

  await assert.rejects(
    service.sendEmail({
      to: "customer@example.com",
      subject: "Test",
      text: "Test",
    }),
    /API token/
  );
});

test("sends email through the configured Mailtrap client", async () => {
  let payload;
  const service = createMailtrapEmailService({
    env: {
      MAILTRAP_API_TOKEN: "token",
      MAILTRAP_FROM_EMAIL: "alerts@helplagbe.example",
      MAILTRAP_FROM_NAME: "HelpLagbe",
    },
    client: {
      send: async (emailPayload) => {
        payload = emailPayload;
        return { success: true, message_ids: ["message-1"] };
      },
    },
  });

  const result = await service.sendEmail({
    to: ["customer@example.com", "customer@example.com"],
    subject: "Test",
    text: "Test body",
    html: "<p>Test body</p>",
  });

  assert.deepEqual(payload.to, [{ email: "customer@example.com" }]);
  assert.equal(payload.from.email, "alerts@helplagbe.example");
  assert.equal(payload.subject, "Test");
  assert.deepEqual(result, {
    messageIds: ["message-1"],
    success: true,
  });
});

test("missing or invalid recipients are skipped", async () => {
  let sendCount = 0;
  const logs = [];
  const result = await sendEmailSafely({
    to: ["", "invalid-email"],
    subject: "Test",
    text: "Test",
    event: "test.event",
    logger: {
      warn: (...args) => logs.push(args),
      error: () => {},
    },
    send: async () => {
      sendCount += 1;
    },
  });

  assert.equal(result, false);
  assert.equal(sendCount, 0);
  assert.equal(logs.length, 1);
});

test("Mailtrap delivery failures are logged and do not throw", async () => {
  const logs = [];
  const result = await sendEmailSafely({
    to: "customer@example.com",
    subject: "Test",
    text: "Test",
    event: "test.event",
    referenceIds: { requestId: "request-1" },
    logger: {
      warn: () => {},
      error: (...args) => logs.push(args),
    },
    send: async () => {
      throw new Error("Mailtrap unavailable");
    },
  });

  assert.equal(result, false);
  assert.equal(logs.length, 1);
  assert.equal(logs[0][0], "Email delivery failed.");
  assert.equal(logs[0][1].event, "test.event");
  assert.equal(logs[0][1].requestId, "request-1");
  assert.equal(logs[0][1].error, "Mailtrap unavailable");
});

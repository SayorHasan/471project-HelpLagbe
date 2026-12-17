import assert from "node:assert/strict";
import test from "node:test";
import {
  createTwilioSmsService,
  normalizePhoneNumber,
  sendSmsSafely,
} from "../src/services/twilioSmsService.js";

test("normalizes local and international phone numbers to E.164", () => {
  assert.equal(normalizePhoneNumber("01712-345678"), "+8801712345678");
  assert.equal(normalizePhoneNumber("8801712345678"), "+8801712345678");
  assert.equal(normalizePhoneNumber("+1 (415) 555-2671"), "+14155552671");
});

test("rejects missing Twilio configuration", async () => {
  const service = createTwilioSmsService({
    env: {},
    client: { messages: { create: async () => ({}) } },
  });

  await assert.rejects(
    service.sendSms({ to: "01712345678", body: "Test" }),
    /configuration is missing/
  );
});

test("sends SMS through the configured Twilio client", async () => {
  let payload;
  const service = createTwilioSmsService({
    env: {
      TWILIO_ACCOUNT_SID: "AC123",
      TWILIO_AUTH_TOKEN: "token",
      TWILIO_PHONE_NUMBER: "+15550001111",
      SMS_DEFAULT_COUNTRY_CODE: "+880",
    },
    client: {
      messages: {
        create: async (messagePayload) => {
          payload = messagePayload;
          return { sid: "SM123", status: "queued" };
        },
      },
    },
  });

  const result = await service.sendSms({
    to: "01712345678",
    body: "HelpLagbe test",
  });

  assert.deepEqual(payload, {
    to: "+8801712345678",
    body: "HelpLagbe test",
    from: "+15550001111",
  });
  assert.deepEqual(result, { sid: "SM123", status: "queued" });
});

test("SMS delivery failures are logged and do not throw", async () => {
  const logs = [];
  const result = await sendSmsSafely({
    to: "+8801712345678",
    body: "Test",
    event: "test.event",
    referenceIds: { requestId: "request-1" },
    logger: {
      warn: () => {},
      error: (...args) => logs.push(args),
    },
    send: async () => {
      throw new Error("Twilio unavailable");
    },
  });

  assert.equal(result, false);
  assert.equal(logs.length, 1);
  assert.equal(logs[0][0], "SMS delivery failed.");
  assert.equal(logs[0][1].event, "test.event");
  assert.equal(logs[0][1].requestId, "request-1");
  assert.equal(logs[0][1].error, "Twilio unavailable");
});

import assert from "node:assert/strict";
import test from "node:test";

import {
  canRequestEarlyStart,
  hasReachedScheduledStart,
  resolveEarlyStartRequest,
} from "../src/utils/earlyStart.js";

const providerId = "provider-1";
const otherProviderId = "provider-2";
const now = new Date("2030-01-01T10:00:00.000Z");
const booking = {
  status: "confirmed",
  provider: { toString: () => providerId },
  startTime: new Date("2030-01-01T11:00:00.000Z"),
};

test("assigned provider can request an early start before the schedule", () => {
  assert.equal(canRequestEarlyStart({ booking, providerId, now }), true);
});

test("another provider cannot request an early start", () => {
  assert.equal(
    canRequestEarlyStart({ booking, providerId: otherProviderId, now }),
    false
  );
});

test("a pending or declined request cannot be requested again early", () => {
  for (const status of ["pending", "declined", "approved"]) {
    assert.equal(
      canRequestEarlyStart({
        booking: { ...booking, earlyStartRequest: { status } },
        providerId,
        now,
      }),
      false
    );
  }
});

test("early requests are unavailable once the scheduled time arrives", () => {
  const startTime = new Date("2030-01-01T11:00:00.000Z");
  assert.equal(
    hasReachedScheduledStart(startTime, new Date("2030-01-01T10:59:59.999Z")),
    false
  );
  assert.equal(hasReachedScheduledStart(startTime, startTime), true);
  assert.equal(
    canRequestEarlyStart({
      booking: { ...booking, startTime },
      providerId,
      now: startTime,
    }),
    false
  );
});

test("declining only resolves the request and leaves the booking scheduled", () => {
  const scheduledBooking = {
    ...booking,
    statusHistory: [{ status: "booked" }],
    earlyStartRequest: {
      status: "pending",
      requestedAt: new Date("2030-01-01T09:00:00.000Z"),
    },
  };
  const historyBeforeDecision = [...scheduledBooking.statusHistory];

  const decision = resolveEarlyStartRequest({
    booking: scheduledBooking,
    decision: "decline",
    respondedBy: "customer-1",
    now,
  });

  assert.equal(decision, "declined");
  assert.equal(scheduledBooking.status, "confirmed");
  assert.deepEqual(scheduledBooking.statusHistory, historyBeforeDecision);
  assert.equal(scheduledBooking.earlyStartRequest.respondedBy, "customer-1");
});

test("a request decided at the scheduled time resolves as expired", () => {
  const scheduledBooking = {
    ...booking,
    earlyStartRequest: { status: "pending" },
  };

  assert.equal(
    resolveEarlyStartRequest({
      booking: scheduledBooking,
      decision: "approve",
      respondedBy: "customer-1",
      now: booking.startTime,
    }),
    "expired"
  );
  assert.equal(scheduledBooking.earlyStartRequest.status, "expired");
});

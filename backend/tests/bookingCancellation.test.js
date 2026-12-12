import assert from "node:assert/strict";
import test from "node:test";

import {
  canCancelBooking,
  getCancellationReasonError,
} from "../src/utils/bookingCancellation.js";

test("customers and providers may cancel confirmed or in-progress bookings", () => {
  assert.equal(canCancelBooking("confirmed"), true);
  assert.equal(canCancelBooking("in-progress"), true);
});

test("completed and cancelled bookings cannot be cancelled again", () => {
  assert.equal(canCancelBooking("completed"), false);
  assert.equal(canCancelBooking("cancelled"), false);
  assert.equal(canCancelBooking("unknown"), false);
});

test("cancellation reasons are required and limited to 500 characters", () => {
  assert.equal(
    getCancellationReasonError("  "),
    "A cancellation reason is required."
  );
  assert.equal(
    getCancellationReasonError("x".repeat(501)),
    "Cancellation reason cannot exceed 500 characters."
  );
  assert.equal(getCancellationReasonError("x".repeat(500)), null);
});

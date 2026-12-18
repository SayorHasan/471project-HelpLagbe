import test from "node:test";
import assert from "node:assert/strict";
import { getPaymentMethod, isCashPending, cashDecisionFields } from "../src/utils/paymentState.js";

const pendingCash = {
  paymentMethod: "cash", paymentStatus: "pending", cashReceiptStatus: "pending", agreedPrice: 500,
};

test("recognizes existing Stripe bookings and pending cash", () => {
  assert.equal(getPaymentMethod({ stripeCheckoutSessionId: "cs_test_123" }), "card");
  assert.equal(isCashPending(pendingCash), true);
  assert.equal(isCashPending({ paymentMethod: "card", paymentStatus: "pending" }), false);
});

test("provider confirmation marks a pending cash amount paid", () => {
  const date = new Date("2026-12-19T00:00:00Z");
  const updated = cashDecisionFields(pendingCash, true, date);
  assert.equal(updated.paymentStatus, "paid");
  assert.equal(updated.paymentAmount, 500);
  assert.equal(updated.paymentPaidAt, date);
});

test("provider rejection leaves cash unpaid and enables retry", () => {
  const updated = cashDecisionFields(pendingCash, false);
  assert.equal(updated.paymentStatus, "unpaid");
  assert.equal(updated.cashReceiptStatus, "not-received");
  assert.equal(updated.paymentAmount, null);
});

test("cannot confirm card, paid cash, or invalid receipt choice", () => {
  assert.throws(() => cashDecisionFields({ ...pendingCash, paymentMethod: "card" }, true));
  assert.throws(() => cashDecisionFields({ ...pendingCash, paymentStatus: "paid" }, true));
  assert.throws(() => cashDecisionFields(pendingCash, "yes"));
});

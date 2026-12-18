import test from "node:test";
import assert from "node:assert/strict";
import { buildPaymentUpdate, paymentDueAction, currentPaymentAction } from "../src/utils/paymentNotifications.js";
import { getNotificationAction } from "../../frontend/src/utils/notificationActions.js";

const bookingId = "0123456789abcdef01234567";
const booking = {
  _id: bookingId, status: "completed", agreedPrice: 500, jobTitle: "Repair",
  paymentStatus: "unpaid",
};

test("payment is due only for a completed unpaid booking", () => {
  assert.equal(paymentDueAction(booking), "due");
  assert.equal(paymentDueAction({ ...booking, paymentStatus: undefined }), "due");
  for (const status of ["confirmed", "in-progress", "cancelled"]) {
    assert.equal(paymentDueAction({ ...booking, status }), null);
  }
  for (const paymentStatus of ["paid", "pending"]) {
    assert.equal(paymentDueAction({ ...booking, paymentStatus }), null);
  }
});

test("restores latest payment alerts from saved booking state", () => {
  assert.equal(currentPaymentAction(booking), "due");
  assert.equal(currentPaymentAction({ ...booking, paymentStatus: "paid", paymentMethod: "card" }), "card-paid");
  assert.equal(currentPaymentAction({ ...booking, paymentStatus: "paid", paymentMethod: "cash" }), "cash-confirmed");
  assert.equal(currentPaymentAction({ ...booking, paymentStatus: "pending", paymentMethod: "cash" }), "cash-requested");
  assert.equal(currentPaymentAction({ ...booking, paymentStatus: "pending", paymentMethod: "card" }), null);
  assert.equal(currentPaymentAction({ ...booking, cashReceiptStatus: "not-received" }), "cash-rejected");
  assert.equal(currentPaymentAction({ ...booking, status: "cancelled" }), null);
});

test("completion alert uses booking amount and route for each participant", () => {
  const event = buildPaymentUpdate(booking, "due");
  assert.equal(event.amount, 500);
  assert.equal(event.paymentStatus, "unpaid");
  const customer = getNotificationAction("booking:updated", event, "customer");
  const provider = getNotificationAction("booking:updated", event, "provider");
  assert.equal(customer.path, `/customer/bookings/${bookingId}/payment`);
  assert.equal(customer.actionLabel, "Pay now");
  assert.equal(provider.path, `/provider/bookings/${bookingId}/payment`);
  assert.match(provider.title, /awaiting customer payment/);
});

test("card and cash events show appropriate role-specific messages", () => {
  const paid = buildPaymentUpdate({ ...booking, paymentStatus: "paid", paymentAmount: 500 }, "card-paid");
  assert.equal(paid.amount, 500);
  assert.equal(getNotificationAction("booking:updated", paid, "provider").title, "Card payment received");
  const cash = buildPaymentUpdate({ ...booking, paymentStatus: "pending" }, "cash-requested");
  assert.equal(getNotificationAction("booking:updated", cash, "provider").actionLabel, "Confirm payment");
  const confirmed = buildPaymentUpdate({ ...booking, paymentStatus: "paid" }, "cash-confirmed");
  assert.match(getNotificationAction("booking:updated", confirmed, "customer").title, /confirmed/);
  const rejected = buildPaymentUpdate(booking, "cash-rejected");
  assert.match(getNotificationAction("booking:updated", rejected, "customer").title, /not received/);
});

test("ordinary updates and malformed booking IDs do not generate payment links", () => {
  assert.equal(getNotificationAction("booking:updated", { bookingId }, "customer"), null);
  assert.equal(getNotificationAction("booking:updated", { bookingId: "../admin", paymentAction: "due" }, "customer"), null);
  assert.equal(getNotificationAction("booking:updated", { bookingId, paymentAction: "due" }, "admin"), null);
  assert.equal(getNotificationAction("quotation:updated", { bookingId, paymentAction: "due" }, "customer"), null);
});

test("provider direct-request alerts open the selected request in the marketplace", () => {
  const payload = { requestId: bookingId, directRequest: true };
  assert.equal(getNotificationAction("request:updated", payload, "provider").path, `/provider/requests?request=${bookingId}`);
  assert.equal(getNotificationAction("request:updated", payload, "customer"), null);
});

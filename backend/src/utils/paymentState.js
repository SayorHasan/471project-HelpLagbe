// Existing Stripe bookings may not yet have paymentMethod saved.
export function getPaymentMethod(booking) {
  return booking.paymentMethod ||
    (booking.stripeCheckoutSessionId || booking.stripePaymentAttemptId || booking.stripePaymentIntentId
      ? "card" : null);
}

export function isCashPending(booking) {
  return getPaymentMethod(booking) === "cash" && booking.paymentStatus === "pending";
}

export function cashDecisionFields(booking, received, now = new Date()) {
  if (!isCashPending(booking) || booking.cashReceiptStatus !== "pending") {
    throw new Error("There is no pending cash payment to confirm.");
  }
  if (typeof received !== "boolean") {
    throw new Error("Cash receipt confirmation must be true or false.");
  }

  return received ? {
    paymentStatus: "paid",
    cashReceiptStatus: "received",
    cashConfirmedAt: now,
    paymentPaidAt: now,
    paymentAmount: booking.agreedPrice,
  } : {
    paymentStatus: "unpaid",
    cashReceiptStatus: "not-received",
    cashConfirmedAt: now,
    paymentPaidAt: null,
    paymentAmount: null,
  };
}

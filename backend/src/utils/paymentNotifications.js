// Only the server's committed booking/payment state creates an alert.
export function buildPaymentUpdate(booking, paymentAction) {
  return {
    bookingId: String(booking._id),
    status: booking.status,
    paymentStatus: booking.paymentStatus || "unpaid",
    paymentAction,
    amount: booking.paymentAmount ?? booking.agreedPrice,
    jobTitle: booking.jobTitle || "Service booking",
    createdAt: booking.updatedAt || new Date(),
  };
}

// Derive the latest notice from persisted payment state; this restores the
// actionable payment notice after a reload or missed socket event.
export function currentPaymentAction(booking) {
  if (booking.status !== "completed") return null;
  if (booking.paymentStatus === "paid") {
    if (booking.paymentMethod === "sslcommerz") return "local-paid";
    return booking.paymentMethod === "cash" ? "cash-confirmed" : "card-paid";
  }
  if (booking.paymentStatus === "pending") {
    return booking.paymentMethod === "cash" ? "cash-requested" : null;
  }
  if (booking.cashReceiptStatus === "not-received") return "cash-rejected";
  return paymentDueAction(booking);
}

export function paymentDueAction(booking) {
  return booking.status === "completed" &&
    (!booking.paymentStatus || booking.paymentStatus === "unpaid") ? "due" : null;
}

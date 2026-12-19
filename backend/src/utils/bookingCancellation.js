export const canCancelBooking = (status) =>
  status === "confirmed" || status === "in-progress";

// Builds the notification for the person who did NOT cancel the booking,
// so the other side is told even when they are offline.
export const buildCancellationNotification = ({
  booking,
  cancelledByRole,
  cancelledByName,
}) => {
  const customerCancelled = cancelledByRole === "customer";
  const who =
    cancelledByName || (customerCancelled ? "The customer" : "The professional");
  const job = booking.jobTitle || booking.jobCategory || "your booking";

  return {
    recipientId: customerCancelled ? booking.provider : booking.customer,
    type: "booking-cancelled",
    title: "Booking cancelled",
    message: `${who} cancelled "${job}". Reason: ${booking.cancellationReason}`,
    targetPath: `${customerCancelled ? "/provider" : "/customer"}/bookings/${booking._id}`,
  };
};

export const getCancellationReasonError = (reason) => {
  if (typeof reason !== "string" || !reason.trim()) {
    return "A cancellation reason is required.";
  }

  if (reason.trim().length > 500) {
    return "Cancellation reason cannot exceed 500 characters.";
  }

  return null;
};

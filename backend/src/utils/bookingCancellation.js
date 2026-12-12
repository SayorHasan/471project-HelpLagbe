export const canCancelBooking = (status) =>
  status === "confirmed" || status === "in-progress";

export const getCancellationReasonError = (reason) => {
  if (typeof reason !== "string" || !reason.trim()) {
    return "A cancellation reason is required.";
  }

  if (reason.trim().length > 500) {
    return "Cancellation reason cannot exceed 500 characters.";
  }

  return null;
};

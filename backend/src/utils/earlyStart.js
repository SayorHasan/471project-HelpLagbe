export const hasReachedScheduledStart = (startTime, now = new Date()) =>
  new Date(startTime).getTime() <= now.getTime();

export const canRequestEarlyStart = ({ booking, providerId, now = new Date() }) =>
  booking.status === "confirmed" &&
  booking.provider.toString() === providerId.toString() &&
  !hasReachedScheduledStart(booking.startTime, now) &&
  !["pending", "approved", "declined"].includes(
    booking.earlyStartRequest?.status
  );

export const resolveEarlyStartRequest = ({
  booking,
  decision,
  respondedBy,
  now = new Date(),
}) => {
  const resolvedDecision = hasReachedScheduledStart(booking.startTime, now)
    ? "expired"
    : decision === "approve"
      ? "approved"
      : "declined";

  booking.earlyStartRequest.status = resolvedDecision;
  booking.earlyStartRequest.respondedAt = now;
  booking.earlyStartRequest.respondedBy = respondedBy;

  return resolvedDecision;
};

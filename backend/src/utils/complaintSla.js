const SLA_WINDOW_HOURS = 24;

export const createComplaintSlaDueAt = (createdAt) =>
  new Date(new Date(createdAt).getTime() + SLA_WINDOW_HOURS * 60 * 60 * 1000);

export const getComplaintSla = (complaint, now = new Date()) => {
  const dueAt = complaint.slaDueAt ? new Date(complaint.slaDueAt) : null;
  const completedAt = complaint.slaCompletedAt
    ? new Date(complaint.slaCompletedAt)
    : null;
  const closed = ["resolved", "rejected"].includes(complaint.status);

  let status = "not_tracked";
  if (dueAt && closed) {
    status = completedAt && completedAt <= dueAt ? "met" : "breached";
  } else if (dueAt && now > dueAt) {
    status = "overdue";
  } else if (dueAt) {
    status = "on_track";
  }

  return { dueAt, completedAt, status, targetHours: SLA_WINDOW_HOURS };
};

const SLA_WINDOW_HOURS = 24;

export const getComplaintPriority = (category) => {
  if (["harassment", "safety", "fraud", "behavior"].includes(category)) return "CRITICAL";
  if (["payment", "cancellation", "no-show", "no_show"].includes(category)) return "HIGH";
  return "STANDARD";
};

export const getComplaintSlaHours = (priority) =>
  priority === "CRITICAL" ? 2 : priority === "HIGH" ? 6 : SLA_WINDOW_HOURS;

export const createComplaintSlaDueAt = (createdAt, priority = "STANDARD") =>
  new Date(new Date(createdAt).getTime() + getComplaintSlaHours(
    ["CRITICAL", "HIGH", "STANDARD"].includes(priority) ? priority : getComplaintPriority(priority)
  ) * 60 * 60 * 1000);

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

  return { dueAt, completedAt, status, targetHours: getComplaintSlaHours(complaint.priority || getComplaintPriority(complaint.category)) };
};

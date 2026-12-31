import { eligibleAdmins } from "../utils/adminAccess.js";
import Complaint from "../models/Complaint.js";
import User from "../models/User.js";
import { createAdministrativeNotifications } from "./administrativeNotifications.js";
import { notifyAllAdmins } from "./adminAlerts.js";
import { createComplaintSlaDueAt, getComplaintPriority, getComplaintSlaHours } from "./complaintSla.js";

const HOUR_MS = 60 * 60 * 1000;
const OPEN_COMPLAINT_MIN_AGE_MS = 12 * HOUR_MS;
const OPEN_COMPLAINT_REMINDER_INTERVAL_MS = 12 * HOUR_MS;
const IN_REVIEW_REMINDER_INTERVAL_MS = 6 * HOUR_MS;
const PROVIDER_MIN_AGE_MS = 24 * HOUR_MS;
const PROVIDER_REMINDER_INTERVAL_MS = 24 * HOUR_MS;
export const ADMIN_REMINDER_INTERVAL_MS = 15 * 60 * 1000;

const timestamp = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.getTime();
};

export const isAdminReminderDue = (lastReminderAt, intervalMs, now) => {
  if (!lastReminderAt) return true;
  const lastReminderTime = timestamp(lastReminderAt);
  const nowTime = timestamp(now);
  return (
    lastReminderTime !== null &&
    nowTime !== null &&
    nowTime - lastReminderTime >= intervalMs
  );
};

export const selectComplaintReminders = (complaints, now) => {
  const nowTime = timestamp(now);
  if (nowTime === null) return [];

  return complaints.flatMap((complaint) => {
    const createdAt = timestamp(complaint.createdAt);
    if (createdAt === null) return [];
    const priority = complaint.priority || getComplaintPriority(complaint.category);
    const urgent = priority === "CRITICAL";
    const high = priority === "HIGH";
    const openAge = urgent ? HOUR_MS : high ? 3 * HOUR_MS : OPEN_COMPLAINT_MIN_AGE_MS;
    const openInterval = urgent ? HOUR_MS / 2 : high ? 2 * HOUR_MS : OPEN_COMPLAINT_REMINDER_INTERVAL_MS;
    const reviewInterval = urgent ? HOUR_MS / 2 : high ? 2 * HOUR_MS : IN_REVIEW_REMINDER_INTERVAL_MS;

    if (
      complaint.status === "open" &&
      nowTime - createdAt >= openAge &&
      isAdminReminderDue(
        complaint.lastAdminReminderAt,
        openInterval,
        now
      )
    ) {
      return [{ complaint, kind: "open" }];
    }

    if (
      complaint.status === "in-review" &&
      isAdminReminderDue(
        complaint.lastAdminReminderAt,
        reviewInterval,
        now
      )
    ) {
      return [{ complaint, kind: "in-review" }];
    }

    return [];
  });
};

export const selectProviderVerificationReminders = (providers, now) => {
  const nowTime = timestamp(now);
  if (nowTime === null) return [];

  return providers.filter((provider) => {
    const createdAt = timestamp(provider.createdAt);
    return (
      provider.role === "provider" &&
      provider.providerVerification === "pending" &&
      createdAt !== null &&
      nowTime - createdAt >= PROVIDER_MIN_AGE_MS &&
      isAdminReminderDue(
        provider.lastAdminReminderAt,
        PROVIDER_REMINDER_INTERVAL_MS,
        now
      )
    );
  });
};

const formatDueTime = (date) =>
  new Date(date).toLocaleString("en-BD", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  });

const sendComplaintReminder = async (reminder, now) => {
  const { complaint, kind } = reminder;
  const dueAt = complaint.slaDueAt
    ? new Date(complaint.slaDueAt)
    : createComplaintSlaDueAt(complaint.createdAt, complaint.priority || getComplaintPriority(complaint.category));
  const overdue = dueAt <= now;
  const message = overdue
    ? `Complaint '${complaint.subject}' is overdue; it was due ${formatDueTime(dueAt)}.`
    : `Complaint '${complaint.subject}' must be reviewed within ${getComplaintSlaHours(complaint.priority || getComplaintPriority(complaint.category))} hours, due ${formatDueTime(dueAt)}.`;
  const alert = {
    type: "admin-complaint-reminder",
    title: kind === "open" ? "Complaint review reminder" : "Complaint follow-up",
    message,
    targetPath: "/admin/complaints",
  };

  if (kind === "open") {
    const saved = await notifyAllAdmins(alert);
    return saved.length > 0;
  }

  const assignedId = complaint.assignedTo || complaint.handledBy;
  if (assignedId) {
    const admin = await User.findOne({
      _id: assignedId,
      ...eligibleAdmins("cases"),
    })
      .select("_id")
      .lean();
    if (admin) {
      const saved = await createAdministrativeNotifications([{
        recipientId: admin._id,
        ...alert,
      }]);
      return saved.length > 0;
    }
  }

  const saved = await notifyAllAdmins(alert);
  return saved.length > 0;
};

const sendProviderVerificationReminder = async (provider, now) => {
  const deadline = new Date(timestamp(provider.createdAt) + 48 * HOUR_MS);
  const overdue = deadline <= now;
  const message = overdue
    ? `Provider ${provider.name} is overdue for verification; the 48-hour deadline was ${formatDueTime(deadline)}.`
    : `Provider ${provider.name} is waiting for verification. Complete within 48 hours of registration, by ${formatDueTime(deadline)}.`;
  const saved = await notifyAllAdmins({
    type: "admin-verification-reminder",
    title: "Provider verification reminder",
    message,
    targetPath: "/admin/providers",
  });
  return saved.length > 0;
};

const reminderDateFilter = (now, intervalMs) => ({
  $or: [
    { lastAdminReminderAt: null },
    { lastAdminReminderAt: { $lte: new Date(now.getTime() - intervalMs) } },
  ],
});

export const runAdminReminders = async (now = new Date()) => {
  const nowDate = new Date(now);
  const nowTime = timestamp(nowDate);
  if (nowTime === null) return;

  const [openComplaints, inReviewComplaints, pendingProviders] =
    await Promise.all([
      Complaint.find({
        status: "open",
        createdAt: { $lte: new Date(nowTime - HOUR_MS) },
        ...reminderDateFilter(nowDate, HOUR_MS / 2),
      })
        .select("subject status priority createdAt slaDueAt assignedTo handledBy lastAdminReminderAt")
        .lean(),
      Complaint.find({
        status: "in-review",
        ...reminderDateFilter(nowDate, HOUR_MS / 2),
      })
        .select("subject status priority createdAt slaDueAt assignedTo handledBy lastAdminReminderAt")
        .lean(),
      User.find({
        role: "provider",
        providerVerification: "pending",
        createdAt: { $lte: new Date(nowTime - PROVIDER_MIN_AGE_MS) },
        ...reminderDateFilter(nowDate, PROVIDER_REMINDER_INTERVAL_MS),
      })
        .select("name role providerVerification createdAt lastAdminReminderAt")
        .lean(),
    ]);

  const complaintReminders = selectComplaintReminders(
    [...openComplaints, ...inReviewComplaints],
    nowDate
  );
  for (const reminder of complaintReminders) {
    try {
      const sent = await sendComplaintReminder(reminder, nowDate);
      if (sent) {
        await Complaint.updateOne(
          { _id: reminder.complaint._id, status: reminder.complaint.status },
          { $set: { lastAdminReminderAt: nowDate } }
        );
      }
    } catch (error) {
      console.error("Could not send admin complaint reminder.", {
        complaintId: String(reminder.complaint._id),
        error: error.message,
      });
    }
  }

  for (const provider of selectProviderVerificationReminders(
    pendingProviders,
    nowDate
  )) {
    try {
      const sent = await sendProviderVerificationReminder(provider, nowDate);
      if (sent) {
        await User.updateOne(
          {
            _id: provider._id,
            role: "provider",
            providerVerification: "pending",
          },
          { $set: { lastAdminReminderAt: nowDate } }
        );
      }
    } catch (error) {
      console.error("Could not send admin provider verification reminder.", {
        providerId: String(provider._id),
        error: error.message,
      });
    }
  }
};

let reminderTimer;
let reminderRunInProgress = false;

const runAdminRemindersSafely = async () => {
  if (reminderRunInProgress) return;
  reminderRunInProgress = true;
  try {
    await runAdminReminders();
  } catch (error) {
    console.error("Admin reminder cycle failed.", error);
  } finally {
    reminderRunInProgress = false;
  }
};

export const startAdminReminders = () => {
  if (reminderTimer) return;
  void runAdminRemindersSafely();
  reminderTimer = setInterval(
    () => void runAdminRemindersSafely(),
    ADMIN_REMINDER_INTERVAL_MS
  );
  reminderTimer.unref?.();
};

export const stopAdminReminders = () => {
  if (!reminderTimer) return;
  clearInterval(reminderTimer);
  reminderTimer = undefined;
};

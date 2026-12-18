import Notification from "../models/Notification.js";
import { emitToUsers } from "../realtime.js";
import { buildAreaMatchCondition } from "./areaMatching.js";

const exactMatch = (value) =>
  new RegExp(
    `^${value.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    "i"
  );

export const buildProviderMatchFilter = ({ area, category }) => {
  if (typeof area !== "string" || !area.trim()) return null;

  const filter = {
    role: "provider",
    isActive: true,
    providerVerification: "approved",
    serviceAreas: buildAreaMatchCondition(area),
  };
  if (typeof category === "string" && category.trim()) {
    filter.serviceCategories = exactMatch(category);
  }
  return filter;
};

export const emitProviderNotifications = (notifications) => {
  for (const notification of notifications) {
    const event = notification.type === "new-job-available"
      ? "new_job_available"
      : "notification:new";
    emitToUsers(
      [notification.recipient],
      event,
      typeof notification.toObject === "function"
        ? notification.toObject()
        : notification
    );
  }
};

export const createNotifications = async ({
  entries,
  type,
  title,
  message,
  requestId,
  session,
  emit = true,
}) => {
  const uniqueEntries = [
    ...new Map(
      entries.map((entry) => [entry.recipientId.toString(), entry])
    ).values(),
  ];

  if (uniqueEntries.length === 0) return [];

  const notifications = await Notification.insertMany(
    uniqueEntries.map(
      ({
        recipientId,
        quotationId,
        targetPath,
        title: entryTitle,
        message: entryMessage,
      }) => ({
        recipient: recipientId,
        type,
        title: entryTitle || title,
        message: entryMessage || message,
        requestId,
        quotationId: quotationId || null,
        targetPath,
      })
    ),
    session ? { session } : {}
  );
  if (emit) emitProviderNotifications(notifications);

  return notifications;
};

export const createProviderNotifications = ({ entries, ...options }) =>
  createNotifications({
    ...options,
    entries: entries.map(({ providerId, ...entry }) => ({
      ...entry,
      recipientId: providerId,
    })),
  });

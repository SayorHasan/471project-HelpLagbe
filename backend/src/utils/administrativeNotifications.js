import Notification from "../models/Notification.js";
import { emitToUsers } from "../realtime.js";

export const createAdministrativeNotifications = async (entries) => {
  const uniqueEntries = [
    ...new Map(entries.map((entry) => [entry.recipientId.toString(), entry])).values(),
  ];
  if (!uniqueEntries.length) return [];

  const notifications = await Notification.insertMany(
    uniqueEntries.map((entry) => ({
      recipient: entry.recipientId,
      type: entry.type,
      title: entry.title,
      message: entry.message,
      targetPath: entry.targetPath,
      requestId: null,
      quotationId: null,
    }))
  );

  for (const notification of notifications) {
    try {
      emitToUsers(
        [notification.recipient],
        "notification:new",
        notification.toObject()
      );
    } catch (error) {
      console.error("Administrative notification persisted but realtime delivery failed.", {
        notificationId: notification._id.toString(),
        error: error.message,
      });
    }
  }

  return notifications;
};

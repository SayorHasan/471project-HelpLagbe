import User from "../models/User.js";
import { createAdministrativeNotifications } from "./administrativeNotifications.js";

export const notifyAllAdmins = async (
  alert,
  {
    findAdmins = () =>
      User.find({ role: "admin", isActive: true }).select("_id").lean(),
    saveNotifications = createAdministrativeNotifications,
  } = {}
) => {
  const admins = await findAdmins();
  const entries = admins.map((admin) => ({
    recipientId: admin._id,
    type: alert.type,
    title: alert.title,
    message: alert.message,
    targetPath: alert.targetPath,
  }));
  return saveNotifications(entries);
};

import User from "../models/User.js";
import { sendSmsSafely } from "../services/twilioSmsService.js";

export const sendSmsToUserSafely = async ({
  userId,
  body,
  event,
  referenceIds,
}) => {
  try {
    const user = await User.findById(userId).select("phone").lean();
    return await sendSmsSafely({
      to: user?.phone,
      body,
      event,
      referenceIds,
    });
  } catch (error) {
    console.error("SMS recipient lookup failed.", {
      event,
      ...referenceIds,
      error: error?.message || "Unknown error",
    });
    return false;
  }
};

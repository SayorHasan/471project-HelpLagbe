import User from "../models/User.js";
import { sendEmailSafely } from "../services/mailtrapEmailService.js";

export const sendEmailToUsersSafely = async ({
  userIds,
  subject,
  text,
  html,
  event,
  referenceIds,
}) => {
  try {
    const users = await User.find({
      _id: { $in: userIds },
    })
      .select("email")
      .lean();

    return await sendEmailSafely({
      to: users.map((user) => user.email),
      subject,
      text,
      html,
      event,
      referenceIds,
    });
  } catch (error) {
    console.error("Email recipient lookup failed.", {
      event,
      ...referenceIds,
      error: error?.message || "Unknown error",
    });
    return false;
  }
};

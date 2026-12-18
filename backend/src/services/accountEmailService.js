import { sendEmailSafely } from "./mailtrapEmailService.js";

const sendAccountActionEmail = async ({
  user,
  token,
  pathname,
  subject,
  text,
}) => {
  const clientUrl = process.env.CLIENT_URL;
  if (!clientUrl) {
    console.error("Account email not sent because CLIENT_URL is not configured.");
    return false;
  }

  let actionUrl;
  try {
    actionUrl = new URL(pathname, clientUrl);
    actionUrl.searchParams.set("token", token);
  } catch (error) {
    console.error("Account email not sent because CLIENT_URL is invalid.", {
      error: error?.message || "Unknown error",
    });
    return false;
  }

  return sendEmailSafely({
    to: [user.email],
    subject,
    text: `${text}\n\n${actionUrl.toString()}\n\nIf you did not request this, you can ignore this email.`,
    event: "auth.account_action",
    referenceIds: { userId: user._id.toString() },
  });
};

export const sendVerificationEmail = (user, token) =>
  sendAccountActionEmail({
    user,
    token,
    pathname: "/verify-email",
    subject: "Verify your HelpLagbe email",
    text: "Verify your email address to activate your HelpLagbe account.",
  });

export const sendPasswordResetEmail = (user, token) =>
  sendAccountActionEmail({
    user,
    token,
    pathname: "/reset-password",
    subject: "Reset your HelpLagbe password",
    text: "Use this one-time link to reset your HelpLagbe password.",
  });

import {
  createAccountToken,
  hashAccountToken,
} from "../utils/accountTokens.js";
import { sendVerificationEmail } from "../services/accountEmailService.js";
import { disconnectUserSockets } from "../realtime.js";
import { clearAuthCookie } from "../utils/authCookies.js";
import { normalizeEmail, normalizePhone } from "../utils/identitySignals.js";

const serializeProfile = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone || "",
  profileImage: user.profileImage || "",
  role: user.role,
  emailVerified: user.emailVerified,
  createdAt: user.createdAt,
});

const isValidPhone = (phone) => {
  const digits = phone.replace(/\D/g, "");
  const compactPhone = phone.replace(/[\s()-]/g, "");
  let parenthesisDepth = 0;
  for (const character of phone) {
    if (character === "(") parenthesisDepth += 1;
    if (character === ")") parenthesisDepth -= 1;
    if (parenthesisDepth < 0) return false;
  }

  return (
    /^\+?\d+$/.test(compactPhone) &&
    parenthesisDepth === 0 &&
    digits.length >= 7 &&
    digits.length <= 15
  );
};

export const getCustomerProfile = (req, res) => {
  return res.status(200).json({
    success: true,
    user: serializeProfile(req.user),
  });
};

export const updateCustomerProfile = async (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email =
    typeof body.email === "string"
      ? body.email.trim().toLowerCase()
      : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";

  if (!name) {
    return res.status(400).json({
      success: false,
      message: "Name is required.",
    });
  }
  if (name.length > 80) {
    return res.status(400).json({
      success: false,
      message: "Name cannot exceed 80 characters.",
    });
  }
  if (
    !email ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid email address.",
    });
  }
  if (!phone || !isValidPhone(phone)) {
    return res.status(400).json({
      success: false,
      message: "Enter a phone number with 7 to 15 digits.",
    });
  }

  try {
    const updatedUser = req.user;
    const emailChanged = email !== updatedUser.email;
    updatedUser.name = name;
    updatedUser.email = email;
    updatedUser.phone = phone;
    updatedUser.normalizedEmail = normalizeEmail(email);
    updatedUser.normalizedPhone = normalizePhone(phone);
    let verificationToken;
    if (emailChanged) {
      verificationToken = createAccountToken();
      updatedUser.emailVerified = false;
      updatedUser.emailVerificationTokenHash =
        hashAccountToken(verificationToken);
      updatedUser.emailVerificationExpiresAt =
        new Date(Date.now() + 24 * 60 * 60 * 1000);
      updatedUser.passwordResetTokenHash = undefined;
      updatedUser.passwordResetExpiresAt = undefined;
      updatedUser.tokenVersion = (updatedUser.tokenVersion ?? 0) + 1;
    }
    await updatedUser.save();

    if (emailChanged) {
      disconnectUserSockets(updatedUser._id);
      clearAuthCookie(res);
      const emailSent = await sendVerificationEmail(
        updatedUser,
        verificationToken
      );
      return res.status(200).json({
        success: true,
        message: emailSent
          ? "Profile updated. Verify your new email before logging in."
          : "Profile updated, but the verification email could not be sent. Request another email to continue.",
        requiresEmailVerification: true,
        emailSent,
        user: serializeProfile(updatedUser),
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      user: serializeProfile(updatedUser),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: Object.values(error.errors)[0]?.message || "Invalid profile details.",
      });
    }

    console.error("Update customer profile error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update your profile.",
    });
  }
};

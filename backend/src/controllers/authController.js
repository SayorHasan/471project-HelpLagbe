
import { skipEmailVerification } from "../utils/emailVerification.js";
import { serializeAuthUser } from "../utils/authUser.js";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import {
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "../services/accountEmailService.js";
import { disconnectUserSockets } from "../realtime.js";
import { generateAccessToken } from "../utils/accessToken.js";
import {
  ACCESS_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  clearAuthCookie,
  readCookie,
  setAuthCookies,
  setCsrfCookie,
} from "../utils/authCookies.js";
import {
  createAccountToken,
  hashAccountToken,
  isValidAccountToken,
} from "../utils/accountTokens.js";
import {
  SERVICE_CATEGORIES,
  SERVICE_AREAS,
} from "../utils/serviceOptions.js";
import { removeUploadedFiles } from "../middleware/uploadMiddleware.js";
import { notifyAllAdmins } from "../utils/adminAlerts.js";
import { getRegistrationSignals, getRequestIp, getDeviceId, normalizeEmail, normalizePhone } from "../utils/identitySignals.js";
import { findRegistrationRisk } from "../utils/suspendedIdentities.js";

const normalizeList = (value) => {
  let items = value;

  if (typeof value === "string") {
    try {
      items = JSON.parse(value);
    } catch {
      items = value.split(",");
    }
  }

  if (!Array.isArray(items)) return [];

  return [...new Set(
    items
      .filter((item) => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean)
  )];
};

const rejectRegistration = async (res, file, status, message) => {
  if (file) await removeUploadedFiles([file]);
  return res.status(status).json({ success: false, message });
};

const dispatchVerificationEmail = (user, token) => {
  void Promise.resolve()
    .then(() => sendVerificationEmail(user, token))
    .catch((error) => {
      console.error(
        "Verification email dispatch failed:",
        error?.message || "Unknown email delivery error."
      );
    });
};

function startSession(req, res, user) {
  const token = generateAccessToken(user);
  const existingCsrfToken = readCookie(
    req.headers?.cookie,
    CSRF_COOKIE_NAME
  );
  const csrfToken = isValidAccountToken(existingCsrfToken)
    ? existingCsrfToken
    : createAccountToken();
  setAuthCookies(res, token, csrfToken);
  return csrfToken;
}

export const register = async (req, res) => {
  const uploadedFile = req.file;
  let createdUser;

  try {
    const body = req.body || {};
    const { name, email, password, role, phone } = body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 80 ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return rejectRegistration(
        res,
        uploadedFile,
        400,
        "Name, email, and password are required."
      );
    }

    if (password.length < 8 || password.length > 128) {
      return rejectRegistration(
        res,
        uploadedFile,
        400,
        "Password must be between 8 and 128 characters."
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      return rejectRegistration(
        res,
        uploadedFile,
        400,
        "Enter a valid email address."
      );
    }

    if (typeof phone === "string" && phone.trim().length > 30) {
      return rejectRegistration(
        res,
        uploadedFile,
        400,
        "Phone number must be 30 characters or fewer."
      );
    }

    const signals = getRegistrationSignals(normalizedEmail, phone, req);
    const risk = await findRegistrationRisk(signals);
    if (risk.blocked) {
      return rejectRegistration(
        res,
        uploadedFile,
        403,
        "Registration is unavailable because this email, phone number, or device is linked to a suspended account. Contact support if you believe this is an error."
      );
    }

    const existingUser = await User.findOne({
      $or: [{ email: normalizedEmail }, { normalizedEmail: signals.email }],
    });

    if (existingUser) {
      const suspended = existingUser.isActive === false && ["customer", "provider"].includes(existingUser.role);
      return rejectRegistration(
        res,
        uploadedFile,
        suspended ? 403 : 409,
        suspended
          ? "Registration is unavailable because this email is linked to a suspended account. Contact support if you believe this is an error."
          : "An account with this email already exists."
      );
    }

    const userRole = role === "provider" ? "provider" : "customer";
    const serviceCategories = normalizeList(body.serviceCategories);
    const serviceAreas = normalizeList(body.serviceAreas);
    const skills = normalizeList(body.skills);
    const experienceYears = Number(body.experienceYears);

    if (uploadedFile && userRole !== "provider") {
      return rejectRegistration(
        res,
        uploadedFile,
        400,
        "Verification documents can only be uploaded for provider accounts."
      );
    }

    if (userRole === "provider") {
      if (
        typeof phone !== "string" ||
        !phone.trim() ||
        phone.trim().length > 30
      ) {
        return rejectRegistration(
          res,
          uploadedFile,
          400,
          "A phone number is required for provider accounts."
        );
      }

      if (!serviceCategories.length || serviceCategories.some(
        (category) => !SERVICE_CATEGORIES.includes(category)
      )) {
        return rejectRegistration(
          res,
          uploadedFile,
          400,
          "Choose at least one valid service category."
        );
      }

      if (!serviceAreas.length || serviceAreas.some(
        (serviceArea) => !SERVICE_AREAS.includes(serviceArea)
      )) {
        return rejectRegistration(
          res,
          uploadedFile,
          400,
          "Choose at least one valid service area."
        );
      }

      if (
        !skills.length ||
        skills.length > 20 ||
        skills.some((skill) => skill.length > 80)
      ) {
        return rejectRegistration(
          res,
          uploadedFile,
          400,
          "Enter between 1 and 20 skills, each 80 characters or fewer."
        );
      }

      if (
        !Number.isInteger(experienceYears) ||
        experienceYears < 0 ||
        experienceYears > 60
      ) {
        return rejectRegistration(
          res,
          uploadedFile,
          400,
          "Experience must be a whole number between 0 and 60."
        );
      }

      if (!uploadedFile) {
        return res.status(400).json({
          success: false,
          message: "Upload one verification document to submit your application.",
        });
      }
    }

    const demo = skipEmailVerification();
    if (demo && !process.env.JWT_SECRET?.trim()) {
      return rejectRegistration(res, uploadedFile, 503, "Login is unavailable because JWT_SECRET is not configured.");
    }
    const hashedPassword = await bcrypt.hash(password, 12);
    const verificationToken = demo ? null : createAccountToken();
    const originalName = uploadedFile
      ? String(uploadedFile.originalname).split(/[\\/]/).pop()
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .slice(0, 120) || "verification-document"
      : undefined;

    createdUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      normalizedEmail: signals.email,
      normalizedPhone: signals.phone,
      registrationIp: signals.ip,
      ...(signals.device ? { deviceId: signals.device, deviceIds: [signals.device] } : {}),
      ...(risk.flaggedIp ? {
        riskFlagged: true,
        riskReason: "Suspicious IP / Duplicate Risk",
        riskMatchedIp: risk.flaggedIp,
        riskFlaggedAt: new Date(),
      } : {}),
      password: hashedPassword,
      emailVerified: demo,
      ...(!demo && {
        emailVerificationTokenHash: hashAccountToken(verificationToken),
        emailVerificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      }),
      role: userRole,
      phone: typeof phone === "string" ? phone.trim() : "",
      address: typeof body.address === "string" ? body.address.trim() : "",
      providerVerification:
        userRole === "provider" ? "pending" : "not-applicable",
      ...(userRole === "provider" && {
        skills,
        experienceYears,
        serviceCategories,
        serviceAreas,
        verificationDocument: {
          storedName: uploadedFile.filename,
          originalName,
          mimeType: uploadedFile.mimetype,
          size: uploadedFile.size,
        },
      }),
    });

    if (userRole === "provider") {
      try {
        await notifyAllAdmins({
          type: "admin-new-provider",
          title: "New provider waiting for verification",
          message: `New provider ${createdUser.name} is waiting for verification. Complete within 48 hours.`,
          targetPath: "/admin/providers",
        });
      } catch (error) {
        console.error("Could not notify admins about a new provider.", error);
      }
    }

    if (demo) {
      const csrfToken = startSession(req, res, createdUser);
      return res.status(201).json({
        success: true,
        message: "Account created.",
        requiresEmailVerification: false,
        emailSent: false,
        email: createdUser.email,
        csrfToken,
        user: serializeAuthUser(createdUser),
      });
    }

    dispatchVerificationEmail(createdUser, verificationToken);

    return res.status(201).json({
      success: true,
      message: "Account created. Check your email for a verification link.",
      requiresEmailVerification: true,
      emailSent: null,
      email: createdUser.email,
    });
  } catch (error) {
    console.error("Registration error:", error);

    if (uploadedFile && !createdUser) {
      await removeUploadedFiles([uploadedFile]);
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Registration failed",
    });
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password +appeal");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

<<<<<<< HEAD
=======
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account has been suspended. Contact support if you believe this is an error.",
      });
    }

>>>>>>> 777ea14 (admin fix)
    const isPasswordValid = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        code: user.role === "provider" ? "PROVIDER_SUSPENDED" : "INACTIVE",
        message: user.appeal?.decision || "Your account has been deactivated",
      });
    }

    if (user.emailVerified === false && !skipEmailVerification()) {
      return res.status(403).json({
        success: false,
        code: "EMAIL_NOT_VERIFIED",
        message: "Verify your email before logging in.",
      });
    }

    if (!process.env.JWT_SECRET?.trim()) {
      return res.status(503).json({
        success: false,
        message: "Login is unavailable because JWT_SECRET is not configured.",
      });
    }

<<<<<<< HEAD
    if (!Number.isInteger(user.tokenVersion) || user.tokenVersion < 0) {
      await User.updateOne(
        { _id: user._id },
        { $set: { tokenVersion: 0 } }
      );
      user.tokenVersion = 0;
    }

    const csrfToken = startSession(req, res, user);
=======
    const ip = getRequestIp(req);
    const device = getDeviceId(req);
    if (ip || device) {
      await User.updateOne({ _id: user._id }, {
        $set: {
          normalizedEmail: normalizeEmail(user.email),
          normalizedPhone: normalizePhone(user.phone),
          ...(ip ? { lastLoginIp: ip } : {}),
          ...(device ? { deviceId: device } : {}),
        },
        ...(device ? { $addToSet: { deviceIds: device } } : {}),
      });
    }
    const csrfToken = await startSession(req, res, user);
>>>>>>> 777ea14 (admin fix)

    return res.status(200).json({
      success: true,
      message: "Login successful",
      csrfToken,
      user: serializeAuthUser(user),
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Login failed",
    });
  }
};

export const getCsrfToken = (req, res) => {
  const existingToken = readCookie(req.headers.cookie, CSRF_COOKIE_NAME);
  const csrfToken = isValidAccountToken(existingToken)
    ? existingToken
    : createAccountToken();
  setCsrfCookie(res, csrfToken);
  // A hint for initial page load only. /me still verifies the session.
  const hasSessionCookie = Boolean(readCookie(req.headers.cookie, ACCESS_COOKIE_NAME));
  res.set("Cache-Control", "private, no-store");
  return res.status(200).json({ success: true, csrfToken, hasSessionCookie });
};

export const getMe = async (req, res) => {
  res.status(200).json({
    success: true,
    user: serializeAuthUser(req.user),
  });
};

export const logout = async (req, res) => {
  try {
    req.user.tokenVersion = (req.user.tokenVersion ?? 0) + 1;
    await req.user.save();
    disconnectUserSockets(req.user._id);
    clearAuthCookie(res);
    return res.status(200).json({ success: true, message: "Logged out." });
  } catch (error) {
    console.error("Logout error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to revoke this session.",
    });
  }
};

export const forgotPassword = async (req, res) => {
  const genericResponse = {
    success: true,
    message: "If an account exists for that email, a reset link will be sent.",
  };
  const email =
    typeof req.body?.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";

  try {
    if (!email || email.length > 254) {
      return res.status(200).json(genericResponse);
    }

    const user = await User.findOne({ email });
    if (!user) return res.status(200).json(genericResponse);

    const token = createAccountToken();
    user.passwordResetTokenHash = hashAccountToken(token);
    user.passwordResetExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    await sendPasswordResetEmail(user, token);
    return res.status(200).json(genericResponse);
  } catch (error) {
    console.error("Forgot password error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to process the password reset request.",
    });
  }
};

export const resetPassword = async (req, res) => {
  const { token, password } = req.body || {};
  if (
    !isValidAccountToken(token) ||
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 128
  ) {
    return res.status(400).json({
      success: false,
      message: "Provide a valid reset token and a password of 8 to 128 characters.",
    });
  }

  try {
    const user = await User.findOne({
      passwordResetTokenHash: hashAccountToken(token),
      passwordResetExpiresAt: { $gt: new Date() },
    });
    if (!user) {
      return res.status(400).json({
        success: false,
        message: "This password reset link is invalid or expired.",
      });
    }

    user.password = await bcrypt.hash(password, 12);
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpiresAt = undefined;
    await user.save();
    disconnectUserSockets(user._id);
    clearAuthCookie(res);

    return res.status(200).json({
      success: true,
      message: "Password reset. Log in with your new password.",
    });
  } catch (error) {
    console.error("Reset password error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to reset the password.",
    });
  }
};

export const verifyEmail = async (req, res) => {
  const token = req.body?.token;
  if (!isValidAccountToken(token)) {
    return res.status(400).json({
      success: false,
      message: "A valid verification token is required.",
    });
  }

  try {
    const user = await User.findOne({
      emailVerificationTokenHash: hashAccountToken(token),
      emailVerificationExpiresAt: { $gt: new Date() },
    });
    if (!user) {
      return res.status(400).json({
        success: false,
        message: "This verification link is invalid or expired.",
      });
    }

    user.emailVerified = true;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpiresAt = undefined;
    await user.save();
    return res.status(200).json({
      success: true,
      message: "Email verified. You can now log in.",
    });
  } catch (error) {
    console.error("Verify email error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to verify this email address.",
    });
  }
};

export const resendVerification = async (req, res) => {
  const genericResponse = {
    success: true,
    message: "If the account needs verification, a new link will be sent.",
  };
  const email =
    typeof req.body?.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";

  try {
    if (!email || email.length > 254) {
      return res.status(200).json(genericResponse);
    }

    const user = await User.findOne({ email });
    if (skipEmailVerification() || !user || user.emailVerified !== false) {
      return res.status(200).json(genericResponse);
    }

    const token = createAccountToken();
    user.emailVerificationTokenHash = hashAccountToken(token);
    user.emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save();
    dispatchVerificationEmail(user, token);
    return res.status(200).json(genericResponse);
  } catch (error) {
    console.error("Resend verification error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to resend the verification email.",
    });
  }
};

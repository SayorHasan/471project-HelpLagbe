
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import {
  ACCESS_COOKIE_NAME,
  hasValidCsrfToken,
  readCookie,
} from "../utils/authCookies.js";
import { isCurrentTokenVersion } from "../utils/accessToken.js";

const authenticateRequest = async (req, res, next, optional) => {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader?.startsWith("Bearer ") ? authHeader.split(" ")[1] : null;
  const cookieToken = readCookie(req.headers.cookie, ACCESS_COOKIE_NAME);
  const token = bearerToken || cookieToken;
  const authenticatedWithCookie = !bearerToken && Boolean(cookieToken);

  if (!token) {
    if (optional) return next();
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please log in.",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    if (optional) return next();
    return res.status(401).json({
      success: false,
      message:
        error.name === "TokenExpiredError"
          ? "Your session has expired. Please log in again."
          : "Invalid authentication token.",
    });
  }

  const user = await User.findById(decoded.id);

  if (!user) {
    if (optional) return next();
    return res.status(401).json({
      success: false,
      message: "User account not found.",
    });
  }

  if (!user.isActive) {
    if (optional) return next();
    return res.status(403).json({
      success: false,
      message: "Your account has been suspended. Contact support if you believe this is an error.",
    });
  }

  if (!isCurrentTokenVersion(decoded, user)) {
    if (optional) return next();
    return res.status(401).json({
      success: false,
      message: "Your session has been revoked. Please log in again.",
    });
  }

  if (
    authenticatedWithCookie &&
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    !hasValidCsrfToken(req)
  ) {
    return res.status(403).json({
      success: false,
      message: "Invalid or missing CSRF token. Refresh the page and try again.",
    });
  }

  req.user = user;

  return next();
};

export const protect = (req, res, next) =>
  authenticateRequest(req, res, next, false);

export const optionalProtect = (req, res, next) =>
  authenticateRequest(req, res, next, true);

export const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource.",
      });
    }

    next();
  };
};

export const requireApprovedProvider = (req, res, next) => {
  if (req.user.role !== "provider") {
    return res.status(403).json({
      success: false,
      message: "Only service providers can access this resource.",
    });
  }

  if (req.user.providerVerification !== "approved") {
    return res.status(403).json({
      success: false,
      message:
        req.user.providerVerification === "rejected"
          ? "Your provider application was rejected."
          : "Your provider account is awaiting admin verification.",
    });
  }

  next();
};

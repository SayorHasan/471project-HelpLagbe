import { hasValidCsrfToken } from "../utils/authCookies.js";

export const requireCsrf = (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return next();
  }
  if (!hasValidCsrfToken(req)) {
    return res.status(403).json({
      success: false,
      message: "Invalid or missing CSRF token. Refresh the page and try again.",
    });
  }
  return next();
};

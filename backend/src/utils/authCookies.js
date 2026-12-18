import { timingSafeEqual } from "node:crypto";

export const ACCESS_COOKIE_NAME = "helplagbe_access";
export const CSRF_COOKIE_NAME = "helplagbe_csrf";

const isProduction = process.env.NODE_ENV === "production";
const sameSite = process.env.AUTH_COOKIE_SAME_SITE ||
  (isProduction ? "none" : "lax");
const cookieOptions = {
  path: "/",
  secure: isProduction || sameSite === "none",
  sameSite,
  ...(process.env.AUTH_COOKIE_DOMAIN
    ? { domain: process.env.AUTH_COOKIE_DOMAIN }
    : {}),
};

export const readCookie = (cookieHeader, name) => {
  for (const value of (cookieHeader || "").split(";")) {
    const separator = value.indexOf("=");
    if (separator < 0) continue;
    if (value.slice(0, separator).trim() === name) {
      try {
        return decodeURIComponent(value.slice(separator + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
};

export const setAuthCookies = (res, accessToken, csrfToken) => {
  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    ...cookieOptions,
    httpOnly: true,
    maxAge: 60 * 60 * 1000,
  });
  setCsrfCookie(res, csrfToken);
};

export const setCsrfCookie = (res, csrfToken) => {
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...cookieOptions,
    httpOnly: false,
    maxAge: 24 * 60 * 60 * 1000,
  });
};

export const clearAuthCookie = (res) => {
  res.clearCookie(ACCESS_COOKIE_NAME, {
    ...cookieOptions,
    httpOnly: true,
  });
};

export const hasValidCsrfToken = (req) => {
  const cookieToken = readCookie(req.headers.cookie, CSRF_COOKIE_NAME);
  const headerToken = req.get("x-csrf-token");
  if (
    typeof cookieToken !== "string" ||
    typeof headerToken !== "string" ||
    cookieToken.length !== headerToken.length
  ) {
    return false;
  }

  return timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken));
};

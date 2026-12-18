import jwt from "jsonwebtoken";

const ALLOWED_LIFETIMES = new Set(["15m", "30m", "1h"]);

export const generateAccessToken = (user) => {
  const configuredLifetime = process.env.JWT_EXPIRES_IN;
  const expiresIn = !configuredLifetime
    ? "1h"
    : ALLOWED_LIFETIMES.has(configuredLifetime)
      ? configuredLifetime
      : "1h";

  if (configuredLifetime && !ALLOWED_LIFETIMES.has(configuredLifetime)) {
    console.error(
      "JWT_EXPIRES_IN must be 15m, 30m, or 1h; using the one-hour default."
    );
  }

  return jwt.sign(
    {
      id: user._id,
      role: user.role,
      tokenVersion: user.tokenVersion ?? 1,
    },
    process.env.JWT_SECRET,
    { expiresIn }
  );
};

export const isCurrentTokenVersion = (decoded, user) =>
  Number.isInteger(user.tokenVersion) &&
  decoded.tokenVersion === user.tokenVersion;

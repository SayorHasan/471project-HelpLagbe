import { skipEmailVerification } from "../utils/emailVerification.js";
import { rateLimit } from "express-rate-limit";

const createLimiter = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message },
  });

export const createLoginLimiter = () =>
  createLimiter(
    15 * 60 * 1000,
    8,
    "Too many login attempts. Please try again later."
  );

export const loginLimiter = createLoginLimiter();

export const registrationLimiter = createLimiter(
  60 * 60 * 1000,
  () => skipEmailVerification() ? 20 : 5,
  "Too many registration attempts. Please try again later."
);

export const passwordRecoveryLimiter = createLimiter(
  60 * 60 * 1000,
  5,
  "Too many account recovery requests. Please try again later."
);

export const uploadLimiter = createLimiter(
  15 * 60 * 1000,
  30,
  "Too many uploads. Please try again later."
);

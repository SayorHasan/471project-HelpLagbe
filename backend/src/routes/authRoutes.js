import express from "express";

import {
  register,
  login,
  getMe,
  logout,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
  getCsrfToken,
} from "../controllers/authController.js";

import { protect } from "../middleware/authMiddleware.js";
import { uploadProviderVerificationDocument } from "../middleware/uploadMiddleware.js";
import {
  loginLimiter,
  passwordRecoveryLimiter,
  registrationLimiter,
  uploadLimiter,
} from "../middleware/rateLimiters.js";
import { requireCsrf } from "../middleware/csrfMiddleware.js";

const router = express.Router();

router.get("/csrf", getCsrfToken);
router.use(requireCsrf);

router.post(
  "/register",
  registrationLimiter,
  uploadLimiter,
  uploadProviderVerificationDocument,
  register
);
router.post("/login", loginLimiter, login);
router.post("/forgot-password", passwordRecoveryLimiter, forgotPassword);
router.post("/reset-password", passwordRecoveryLimiter, resetPassword);
router.post("/verify-email", passwordRecoveryLimiter, verifyEmail);
router.post("/resend-verification", passwordRecoveryLimiter, resendVerification);

router.get("/me", protect, getMe);
router.post("/logout", protect, logout);

export default router;
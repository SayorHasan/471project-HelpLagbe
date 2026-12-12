import express from "express";

import {
  register,
  login,
  getMe,
} from "../controllers/authController.js";

import { protect } from "../middleware/authMiddleware.js";
import { uploadProviderVerificationDocument } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.post(
  "/register",
  uploadProviderVerificationDocument,
  register
);
router.post("/login", login);

router.get("/me", protect, getMe);

export default router;
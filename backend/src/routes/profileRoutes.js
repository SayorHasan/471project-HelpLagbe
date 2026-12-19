import express from "express";

import {
  getMyProfile,
  updateMyProfile,
  uploadProfilePhoto,
  removeProfilePhoto,
  addPortfolioImage,
  deletePortfolioImage,
  getProviderPublicProfile,
} from "../controllers/profileController.js";

import {
  protect,
  authorizeRoles,
} from "../middleware/authMiddleware.js";

import { uploadSingleImage } from "../middleware/uploadMiddleware.js";
import { uploadLimiter } from "../middleware/rateLimiters.js";

const router = express.Router();

router.use(protect);

router.get("/me", getMyProfile);
router.put("/me", updateMyProfile);
router.post("/me/photo", uploadLimiter, uploadSingleImage, uploadProfilePhoto);
router.delete("/me/photo", removeProfilePhoto);

router.post(
  "/me/portfolio",
  authorizeRoles("provider"),
  uploadLimiter,
  uploadSingleImage,
  addPortfolioImage
);

router.delete(
  "/me/portfolio/:imageId",
  authorizeRoles("provider"),
  deletePortfolioImage
);

router.get("/providers/:providerId", getProviderPublicProfile);

export default router;
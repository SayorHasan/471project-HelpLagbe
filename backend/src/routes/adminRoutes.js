
import express from "express";

import {
  getPendingProviders,
  updateProviderVerification,
} from "../controllers/adminController.js";

import {
  protect,
  authorizeRoles,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRoles("admin"));

router.get("/providers/pending", getPendingProviders);

router.patch(
  "/providers/:providerId/verification",
  updateProviderVerification
);

export default router;

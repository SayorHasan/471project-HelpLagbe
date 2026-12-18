
import express from "express";

import {
  getDashboardSummary,
  getPendingProviders,
  getAdminUsers,
  getAdminBookings,
  getAdminAuditLogs,
  updateProviderVerification,
  setProviderSuspension,
  changeUserRole,
  downloadProviderVerificationDocument,
} from "../controllers/adminController.js";

import {
  protect,
  authorizeRoles,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRoles("admin"));

router.get("/dashboard-summary", getDashboardSummary);
router.get("/providers/pending", getPendingProviders);
router.get("/users", getAdminUsers);
router.get("/bookings", getAdminBookings);
router.get("/audit-logs", getAdminAuditLogs);
router.patch("/users/:userId/role", changeUserRole);
router.patch("/providers/:providerId/suspension", setProviderSuspension);
router.get(
  "/providers/:providerId/verification-document",
  downloadProviderVerificationDocument
);

router.patch(
  "/providers/:providerId/verification",
  updateProviderVerification
);

export default router;

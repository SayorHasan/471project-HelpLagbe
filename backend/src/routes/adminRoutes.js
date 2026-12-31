
import desk from "./adminDesk.js";
import { requireAccess } from "../utils/adminAccess.js";
import express from "express";

import {
  getDashboardSummary,
  getPendingProviders,
  getAdminUsers,
  getAdminBookings,
  getAdminAuditLogs,
  updateProviderVerification,
  setProviderSuspension,
  setUserSuspension,
  changeUserRole,
  downloadProviderVerificationDocument,
} from "../controllers/adminController.js";

import {
  protect,
  authorizeRoles,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRoles("admin"));

router.use("/desk",desk);
router.get("/dashboard-summary", getDashboardSummary);
<<<<<<< HEAD
router.get("/providers/pending", requireAccess("providers"), getPendingProviders);
router.get("/users", requireAccess("users"), getAdminUsers);
router.get("/bookings", requireAccess("users"), getAdminBookings);
router.get("/audit-logs", requireAccess("audit"), getAdminAuditLogs);
router.patch("/users/:userId/role", requireAccess("roles"), changeUserRole);
router.patch("/providers/:providerId/suspension", requireAccess("providers"), setProviderSuspension);
=======
router.get("/providers/pending", getPendingProviders);
router.get("/users", getAdminUsers);
router.get("/bookings", getAdminBookings);
router.get("/audit-logs", getAdminAuditLogs);
router.patch("/users/:userId/role", changeUserRole);
router.patch("/users/:userId/suspension", setUserSuspension);
router.patch("/providers/:providerId/suspension", setProviderSuspension);
>>>>>>> 777ea14 (admin fix)
router.get(
  "/providers/:providerId/verification-document",
  requireAccess("providers"), downloadProviderVerificationDocument
);

router.patch(
  "/providers/:providerId/verification",
  requireAccess("providers"), updateProviderVerification
);

export default router;

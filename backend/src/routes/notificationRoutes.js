import express from "express";
import {
  getProviderNotifications,
  markAllProviderNotificationsRead,
  markProviderNotificationRead,
} from "../controllers/notificationController.js";
import {
  authorizeRoles,
  protect,
  requireApprovedProvider,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRoles("provider"), requireApprovedProvider);

router.get("/", getProviderNotifications);
router.patch("/read-all", markAllProviderNotificationsRead);
router.patch("/:notificationId/read", markProviderNotificationRead);

export default router;

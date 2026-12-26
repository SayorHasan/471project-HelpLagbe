import express from "express";
import {
  getNotifications,
  clearNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../controllers/notificationController.js";
import {
  authorizeRoles,
  protect,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRoles("provider", "customer", "admin"));

router.get("/", getNotifications);
router.patch("/read-all", markAllNotificationsRead);
router.patch("/clear", clearNotifications);
router.patch("/:notificationId/read", markNotificationRead);

export default router;

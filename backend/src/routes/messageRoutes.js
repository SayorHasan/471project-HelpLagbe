import express from "express";
import {
  getUnreadMessageCount,
  markMessagesRead,
  authorizeWorkspaceBooking,
} from "../controllers/workspaceController.js";
import {
  authorizeRoles,
  protect,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);
router.get(
  "/unread-count",
  authorizeRoles("customer", "provider"),
  getUnreadMessageCount
);
router.patch(
  "/:bookingId/read",
  authorizeRoles("customer", "provider"),
  authorizeWorkspaceBooking,
  markMessagesRead
);

export default router;

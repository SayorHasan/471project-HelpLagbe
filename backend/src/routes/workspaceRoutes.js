import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import {
  authorizeWorkspaceBooking,
  getWorkspace,
  getMessages,
  getWorkspaceImage,
  sendMessage,
  shareImage,
} from "../controllers/workspaceController.js";
import { uploadWorkspaceImage } from "../middleware/uploadMiddleware.js";
import { uploadLimiter } from "../middleware/rateLimiters.js";

const router = express.Router();

// Every workspace route needs a logged-in user
router.use(protect);

router.get(
  "/bookings/:bookingId/files/:filename",
  authorizeWorkspaceBooking,
  getWorkspaceImage
);
router.get("/:bookingId", getWorkspace);
router.get("/:bookingId/messages", getMessages);
router.post("/:bookingId/messages", sendMessage);
router.post(
  "/:bookingId/images",
  uploadLimiter,
  authorizeWorkspaceBooking,
  uploadWorkspaceImage,
  shareImage
);

export default router;
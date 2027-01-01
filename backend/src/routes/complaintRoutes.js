import { requireAccess } from "../utils/adminAccess.js";
import express from "express";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import {
  addStatement,
  createComplaint,
  getMyComplaints,
  getMyComplaint,
  getAllComplaints,
  updateComplaintStatus,
  getComplaintMessages,
  sendComplaintMessage,
  getComplaintEvidence,
  enforceComplaint,
} from "../controllers/complaintController.js";
import { uploadComplaintEvidence } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.use(protect, requireAccess("cases"));

router.post("/", authorizeRoles("customer", "provider"), uploadComplaintEvidence, createComplaint);

router.post("/:complaintId/statements", authorizeRoles("customer", "provider"), addStatement);
router.get("/me", authorizeRoles("customer", "provider"), getMyComplaints);
router.get("/:complaintId", authorizeRoles("customer", "provider"), getMyComplaint);

router.get("/", authorizeRoles("admin"), getAllComplaints);
router.get("/:complaintId/messages", getComplaintMessages);
router.post("/:complaintId/messages", uploadComplaintEvidence, sendComplaintMessage);
router.get("/:complaintId/evidence/:fileId", getComplaintEvidence);
router.post("/:complaintId/enforce", authorizeRoles("admin"), enforceComplaint);

router.patch(
  "/:complaintId/status",
  authorizeRoles("admin"),
  updateComplaintStatus
);

export default router;

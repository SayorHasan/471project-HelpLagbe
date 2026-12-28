import { requireAccess } from "../utils/adminAccess.js";
import express from "express";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import {
  addStatement,
  createComplaint,
  getMyComplaints,
  getAllComplaints,
  updateComplaintStatus,
} from "../controllers/complaintController.js";

const router = express.Router();

router.use(protect, requireAccess("cases"));

router.post("/", authorizeRoles("customer", "provider"), createComplaint);

router.post("/:complaintId/statements", authorizeRoles("customer", "provider"), addStatement);
router.get("/me", authorizeRoles("customer", "provider"), getMyComplaints);

router.get("/", authorizeRoles("admin"), getAllComplaints);

router.patch(
  "/:complaintId/status",
  authorizeRoles("admin"),
  updateComplaintStatus
);

export default router;


import express from "express";

import {
  createServiceRequest,
  getMyServiceRequests,
  getOpenServiceRequests,
} from "../controllers/serviceRequestController.js";

import {
  protect,
  authorizeRoles,
  requireApprovedProvider,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// All service request routes require authentication.
router.use(protect);

// Customer routes
router.post(
  "/",
  authorizeRoles("customer"),
  createServiceRequest
);

router.get(
  "/my",
  authorizeRoles("customer"),
  getMyServiceRequests
);

// Approved provider route
router.get(
  "/open",
  authorizeRoles("provider"),
  requireApprovedProvider,
  getOpenServiceRequests
);

export default router;

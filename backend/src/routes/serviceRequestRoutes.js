
import express from "express";

import {
  createServiceRequest,
  getMyServiceRequests,
  getOpenServiceRequests,
  updateServiceRequest,
  cancelServiceRequest,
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

router.patch(
  "/:requestId",
  authorizeRoles("customer"),
  updateServiceRequest
);

router.put(
  "/:requestId",
  authorizeRoles("customer"),
  updateServiceRequest
);

router.post(
  "/:requestId/cancel",
  authorizeRoles("customer"),
  cancelServiceRequest
);

// Approved provider route
router.get(
  "/open",
  authorizeRoles("provider"),
  requireApprovedProvider,
  getOpenServiceRequests
);

export default router;

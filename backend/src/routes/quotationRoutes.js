
import express from "express";

import {
  createQuotation,
  getRequestQuotations,
} from "../controllers/quotationController.js";

import {
  protect,
  authorizeRoles,
  requireApprovedProvider,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

// Approved providers submit quotations
router.post(
  "/:requestId",
  authorizeRoles("provider"),
  requireApprovedProvider,
  createQuotation
);

// Customers view quotations for their own requests
router.get(
  "/request/:requestId",
  authorizeRoles("customer"),
  getRequestQuotations
);

export default router;

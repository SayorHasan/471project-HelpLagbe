
import express from "express";

import {
  createQuotation,
  createCounterOffer,
  getRequestQuotations,
  getProviderQuotations,
} from "../controllers/quotationController.js";
import { declineQuotation } from "../controllers/quotationDeclineController.js";

import {
  protect,
  authorizeRoles,
  requireApprovedProvider,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.get(
  "/provider",
  authorizeRoles("provider"),
  requireApprovedProvider,
  getProviderQuotations
);

// Approved providers submit quotations
router.post(
  "/:requestId",
  authorizeRoles("provider"),
  requireApprovedProvider,
  createQuotation
);

router.post(
  "/:quotationId/offers",
  authorizeRoles("customer", "provider"),
  createCounterOffer
);

router.patch(
  "/:quotationId/decline",
  authorizeRoles("customer"),
  declineQuotation
);

// Customers view quotations for their own requests
router.get(
  "/request/:requestId",
  authorizeRoles("customer"),
  getRequestQuotations
);

export default router;

import express from "express";

import {
  acceptQuotation,
  getCustomerBookings,
  getProviderBookings,
  getBookingById,
  updateBookingStatus,
  uploadBookingEvidence,
} from "../controllers/bookingController.js";

import {
  protect,
  authorizeRoles,
  requireApprovedProvider,
} from "../middleware/authMiddleware.js";
import { uploadWorkEvidence } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.use(protect);

// Customer accepts a quotation.
router.post(
  "/accept/:quotationId",
  authorizeRoles("customer"),
  acceptQuotation
);

// Customer views bookings.
router.get(
  "/customer",
  authorizeRoles("customer"),
  getCustomerBookings
);

// Approved provider views bookings.
router.get(
  "/provider",
  authorizeRoles("provider"),
  requireApprovedProvider,
  getProviderBookings
);

// Customer, provider or admin views one booking.
router.get(
  "/:bookingId",
  authorizeRoles("customer", "provider", "admin"),
  getBookingById
);

// Customer or provider updates booking status.
router.patch(
  "/:bookingId/status",
  authorizeRoles("customer", "provider"),
  updateBookingStatus
);

router.post(
  "/:bookingId/evidence",
  authorizeRoles("provider"),
  requireApprovedProvider,
  uploadWorkEvidence,
  uploadBookingEvidence
);

export default router;
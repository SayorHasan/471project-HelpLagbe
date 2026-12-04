import express from "express";

import {
  acceptQuotation,
  getCustomerBookings,
  getProviderBookings,
  getBookingById,
  updateBookingStatus,
} from "../controllers/bookingController.js";

import {
  protect,
  authorizeRoles,
  requireApprovedProvider,
} from "../middleware/authMiddleware.js";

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

export default router;
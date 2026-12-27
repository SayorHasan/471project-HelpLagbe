import { requireAccess } from "../utils/adminAccess.js";
import { advanceVisit } from "../services/bookingJourney.js";
import { bookingAction, requestVerification } from "../controllers/bookingActions.js";
import express from "express";

import {
  acceptQuotation,
  getCustomerBookings,
  getCustomerPendingEarlyStartRequests,
  getProviderBookings,
  getBookingById,
  requestEarlyStart,
  respondToEarlyStartRequest,
  updateBookingStatus,
  uploadBookingEvidence,
} from "../controllers/bookingController.js";

import {
  protect,
  authorizeRoles,
  requireApprovedProvider,
} from "../middleware/authMiddleware.js";
import { uploadWorkEvidence } from "../middleware/uploadMiddleware.js";
import { uploadLimiter } from "../middleware/rateLimiters.js";

const router = express.Router();

router.use(protect);

// Either participant can accept the other participant's latest offer.
router.post(
  "/accept/:quotationId",
  authorizeRoles("customer", "provider"),
  acceptQuotation
);

router.post("/:bookingId/verification-request", authorizeRoles("provider"), requireApprovedProvider, requestVerification);
router.post("/:bookingId/visit", authorizeRoles("provider"), requireApprovedProvider, advanceVisit);
router.post("/:bookingId/code", authorizeRoles("customer"), bookingAction);
router.post("/:bookingId/reschedule", authorizeRoles("customer", "provider"), bookingAction);

// Customer views bookings.
router.get(
  "/customer",
  authorizeRoles("customer"),
  getCustomerBookings
);

router.get(
  "/customer/early-start-requests",
  authorizeRoles("customer"),
  getCustomerPendingEarlyStartRequests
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
  requireAccess("cases"),
  getBookingById
);

// Customer or provider updates booking status.
router.patch(
  "/:bookingId/status",
  authorizeRoles("customer", "provider"),
  updateBookingStatus
);

router.post(
  "/:bookingId/early-start-request",
  authorizeRoles("provider"),
  requireApprovedProvider,
  requestEarlyStart
);

router.post(
  "/:bookingId/early-start-decision",
  authorizeRoles("customer"),
  respondToEarlyStartRequest
);

router.post(
  "/:bookingId/evidence",
  authorizeRoles("provider"),
  requireApprovedProvider,
  uploadLimiter,
  uploadWorkEvidence,
  uploadBookingEvidence
);

export default router;
import express from "express";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import {
  confirmCashPayment,
  createPaymentCheckout,
  getPaymentNotices,
  refreshPayment,
  requestCashPayment,
  stripeWebhook,
} from "../controllers/paymentController.js";

const router = express.Router();
router.post("/webhook", stripeWebhook);
router.use(protect);

router.get("/notices", authorizeRoles("customer", "provider"), getPaymentNotices);
router.post("/bookings/:bookingId/checkout", authorizeRoles("customer"), createPaymentCheckout);
router.post("/bookings/:bookingId/refresh", authorizeRoles("customer", "provider"), refreshPayment);
router.post("/bookings/:bookingId/cash", authorizeRoles("customer"), requestCashPayment);
router.post("/bookings/:bookingId/cash/confirm", authorizeRoles("provider"), confirmCashPayment);

export default router;

import { available, localReturn, startLocal } from "../services/localCheckout.js";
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
// Gateway callbacks reconcile against the server-side session before applying payment.
router.post(["/local/return", "/local/return/ipn"], express.urlencoded({ extended: false }), localReturn);
router.use(protect);

router.get("/local", authorizeRoles("customer"), (_req, res) => res.json({ available: available() }));
router.post("/bookings/:bookingId/local", authorizeRoles("customer"), startLocal);
router.get("/notices", authorizeRoles("customer", "provider"), getPaymentNotices);
router.post("/bookings/:bookingId/checkout", authorizeRoles("customer"), createPaymentCheckout);
router.post("/bookings/:bookingId/refresh", authorizeRoles("customer", "provider"), refreshPayment);
router.post("/bookings/:bookingId/cash", authorizeRoles("customer"), requestCashPayment);
router.post("/bookings/:bookingId/cash/confirm", authorizeRoles("provider"), confirmCashPayment);

export default router;

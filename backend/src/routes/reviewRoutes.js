import express from "express";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import {
  createReview,
  getMyReviews,
  getCustomerReviews,
} from "../controllers/reviewController.js";

const router = express.Router();

router.use(protect);

router.post(
  "/booking/:bookingId",
  authorizeRoles("customer", "provider"),
  createReview
);

router.get(
  "/provider/me",
  authorizeRoles("provider"),
  getMyReviews
);

router.get(
  "/customer/me",
  authorizeRoles("customer"),
  getCustomerReviews
);

export default router;

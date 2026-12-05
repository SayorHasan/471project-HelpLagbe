import express from "express";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import {
  createReview,
  getMyReviews,
} from "../controllers/reviewController.js";

const router = express.Router();

router.use(protect);

router.post(
  "/booking/:bookingId",
  authorizeRoles("customer"),
  createReview
);

router.get(
  "/provider/me",
  authorizeRoles("provider"),
  getMyReviews
);

export default router;

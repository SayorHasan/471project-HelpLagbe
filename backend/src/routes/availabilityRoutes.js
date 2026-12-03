
import express from "express";

import {
  getMyAvailability,
  updateMyAvailability,
} from "../controllers/availabilityController.js";

import {
  protect,
  authorizeRoles,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRoles("provider"));

router.get("/me", getMyAvailability);

router.put("/me", updateMyAvailability);

export default router;

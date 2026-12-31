import express from "express";
import { getDashboardSidebarCounts } from "../controllers/dashboardController.js";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get(
  "/sidebar-counts",
  protect,
  authorizeRoles("customer", "provider", "admin"),
  getDashboardSidebarCounts
);

export default router;

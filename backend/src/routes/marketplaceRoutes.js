import express from "express";

import { getMarketplaceRequests } from "../controllers/marketplaceController.js";

import {
  protect,
  authorizeRoles,
  requireApprovedProvider,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.get(
  "/requests",
  protect,
  authorizeRoles("provider"),
  requireApprovedProvider,
  getMarketplaceRequests
);

export default router;
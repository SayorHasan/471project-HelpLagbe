import express from "express";

import {
  getCustomerProfile,
  updateCustomerProfile,
} from "../controllers/userController.js";
import {
  authorizeRoles,
  protect,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRoles("customer"));

router.get("/profile", getCustomerProfile);
router.put("/profile", updateCustomerProfile);

export default router;

import express from "express";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import { getMyHistory } from "../controllers/historyController.js";

const router = express.Router();

router.use(protect);

router.get("/me", authorizeRoles("customer", "provider"), getMyHistory);

export default router;
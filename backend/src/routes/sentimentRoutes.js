import express from "express";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import { getMySentimentSummary } from "../controllers/sentimentController.js";

const router = express.Router();

router.use(protect);

router.get("/provider/me", authorizeRoles("provider"), getMySentimentSummary);

export default router;
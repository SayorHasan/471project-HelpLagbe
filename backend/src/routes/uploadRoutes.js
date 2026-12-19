import path from "node:path";
import express from "express";
import {
  getEvidencePhoto,
  getRequestPhoto,
} from "../controllers/jobPhotoController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

// Profile and portfolio photos are public, like the profiles they appear on.
router.use(
  "/profile",
  express.static(path.resolve(process.cwd(), "uploads", "profile"))
);

// Job photos can show people's homes, so each one needs a permission check.
router.get("/requests/:filename", protect, getRequestPhoto);
router.get("/evidence/:filename", protect, getEvidencePhoto);

export default router;

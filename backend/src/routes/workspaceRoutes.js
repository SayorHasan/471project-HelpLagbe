import express from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { protect } from "../middleware/authMiddleware.js";
import { getWorkspace, getMessages, sendMessage, shareImage } from "../controllers/workspaceController.js";

const router = express.Router();

// Where shared images are saved
const uploadDir = path.join("uploads", "workspace");
fs.mkdirSync(uploadDir, { recursive: true });

const EXTENSIONS = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + EXTENSIONS[file.mimetype]),
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    if (EXTENSIONS[file.mimetype]) cb(null, true);
    else cb(new Error("Only JPG, PNG and WEBP images are allowed."));
  },
});

// Every workspace route needs a logged-in user
router.use(protect);

router.get("/:bookingId", getWorkspace);
router.get("/:bookingId/messages", getMessages);
router.post("/:bookingId/messages", sendMessage);
router.post("/:bookingId/images", upload.single("image"), shareImage);

// Turn upload errors into a clear message
router.use((error, req, res, next) => {
  res.status(400).json({ success: false, message: error.message });
});

export default router;
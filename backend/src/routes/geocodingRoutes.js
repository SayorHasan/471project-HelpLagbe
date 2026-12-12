import express from "express";
import {
  reverseGeocodeController,
  searchAddressesController,
} from "../controllers/geocodingController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);
router.get("/search", searchAddressesController);
router.get("/reverse", reverseGeocodeController);

export default router;
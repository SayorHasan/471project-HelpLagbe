import express from "express";
import { searchProfessionals, getProfessionalById } from "../controllers/professionalController.js";

const router = express.Router();

router.get("/", searchProfessionals);     // search + filters
router.get("/:id", getProfessionalById);  // one professional's profile

export default router;
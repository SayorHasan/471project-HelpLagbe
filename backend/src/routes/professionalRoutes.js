import express from "express";
import { searchProfessionals, getProfessionalById } from "../controllers/professionalController.js";
import { getProfessionalSuggestions } from "../controllers/professionalSuggestionController.js";
import { optionalProtect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", optionalProtect, searchProfessionals);     // search + filters
router.get("/suggestions", getProfessionalSuggestions);
router.get("/:id", optionalProtect, getProfessionalById);  // one professional's profile

export default router;
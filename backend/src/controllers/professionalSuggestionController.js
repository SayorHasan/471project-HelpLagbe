import User from "../models/User.js";
import {
  buildProfessionalSuggestions,
  isValidSuggestionQuery,
} from "../utils/professionalSuggestions.js";

export const getProfessionalSuggestions = async (req, res) => {
  try {
    const { keyword = "" } = req.query;
    if (!isValidSuggestionQuery(keyword)) {
      return res.status(400).json({
        success: false,
        message: "Search keyword must be text of at most 100 characters.",
      });
    }
    if (!keyword.trim()) {
      return res.json({ success: true, suggestions: [] });
    }

    const skills = await User.distinct("skills", {
      role: "provider",
      providerVerification: "approved",
      isActive: true,
    });

    return res.json({
      success: true,
      suggestions: buildProfessionalSuggestions(keyword, skills),
    });
  } catch (error) {
    console.error("Professional suggestions error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load search suggestions.",
    });
  }
};

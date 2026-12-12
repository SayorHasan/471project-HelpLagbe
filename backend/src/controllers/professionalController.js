import mongoose from "mongoose";
import User from "../models/User.js";

// Escape user text so it is safe inside a regular expression
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// MODULE 1: GET /api/professionals?keyword=&category=&area=&minExperience=
export const searchProfessionals = async (req, res) => {
  try {
    const { keyword, category, area, minExperience } = req.query;

    // Only show verified, active providers
    const filter = {
      role: "provider",
      providerVerification: "approved",
      isActive: true,
    };

    if (category) filter.serviceCategories = category;
    if (area) filter.serviceAreas = area;

    if (minExperience !== undefined && minExperience !== "") {
      const years = Number(minExperience);
      if (!Number.isFinite(years) || years < 0) {
        return res.status(400).json({ success: false, message: "Invalid experience value." });
      }
      filter.experienceYears = { $gte: years };
    }

    if (keyword && keyword.trim()) {
      const pattern = new RegExp(escapeRegex(keyword.trim()), "i");
      filter.$or = [{ name: pattern }, { skills: pattern }];
    }

    const professionals = await User.find(filter)
      .select("name profileImage skills experienceYears serviceCategories serviceAreas serviceLocation serviceCharges")
      .sort({ experienceYears: -1, name: 1 });

    return res.status(200).json({ success: true, count: professionals.length, professionals });
  } catch (error) {
    console.error("Search professionals error:", error);
    return res.status(500).json({ success: false, message: "Failed to search professionals." });
  }
};

// MODULE 1: GET /api/professionals/:id
export const getProfessionalById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid professional ID." });
    }

    const professional = await User.findOne({
      _id: req.params.id,
      role: "provider",
      providerVerification: "approved",
      isActive: true,
    }).select("name profileImage phone skills experienceYears serviceCategories serviceAreas serviceCharges portfolioImages createdAt");

    if (!professional) {
      return res.status(404).json({ success: false, message: "Professional not found." });
    }

    return res.status(200).json({ success: true, professional });
  } catch (error) {
    console.error("Get professional error:", error);
    return res.status(500).json({ success: false, message: "Failed to load professional." });
  }
};
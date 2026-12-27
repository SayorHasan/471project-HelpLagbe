
import mongoose from "mongoose";
import Availability from "../models/Availability.js";
import User from "../models/User.js";
import { reliability } from "../services/providerMatches.js";
import { syncProviderOpportunities } from "../services/syncProviderOpportunities.js";
import { isValidLocationCoordinates } from "../utils/locationCoordinates.js";
import express from "express";

import {
  getAvailabilityStatus,
  getMyAvailability,
  updateMyAvailability,
} from "../controllers/availabilityController.js";

import {
  protect,
  authorizeRoles,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRoles("provider"));

router.get("/status", getAvailabilityStatus);

router.get("/me", getMyAvailability);

router.put("/me", updateMyAvailability);

router.get("/tools", async (req, res) => {
  const provider = req.user._id;
  const [plan, profile, stats] = await Promise.all([
    Availability.findOne({ provider }).select("online radiusKm bufferMinutes dailyLimit").lean(),
    User.findById(provider).select("profileImage serviceCategories serviceAreas skills serviceLocation serviceCharges portfolioImages").lean(),
    reliability([provider]),
  ]);
  const checklist = {
    "Profile photo": !!profile.profileImage, "Service categories": !!profile.serviceCategories?.length,
    "Service areas": !!profile.serviceAreas?.length, "Skills": !!profile.skills?.length,
    "Public service pin": !!profile.serviceLocation && isValidLocationCoordinates(profile.serviceLocation),
    "Service prices": !!profile.serviceCharges?.length, "Portfolio": !!profile.portfolioImages?.length,
  };
  res.json({ settings: { online: plan?.online ?? true, radiusKm: plan?.radiusKm || 0,
    bufferMinutes: plan?.bufferMinutes || 0, dailyLimit: plan?.dailyLimit || 0 },
    checklist, stats: stats.get(String(provider)) });
});

router.put("/tools", async (req, res) => {
  const provider = req.user._id;
  const { online, radiusKm, bufferMinutes, dailyLimit } = req.body || {};
  const within = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
  if (typeof online !== "boolean" || !within(radiusKm, 200) || !within(bufferMinutes, 240) || !within(dailyLimit, 50))
    return res.status(400).json({ message: "Check your travel and capacity limits." });
  if (radiusKm) {
    const user = await User.findById(provider).select("serviceLocation").lean();
    if (!user.serviceLocation || !isValidLocationCoordinates(user.serviceLocation))
      return res.status(400).json({ message: "Set a public service pin in My Profile before using a radius." });
  }
  const settings = { online, radiusKm, bufferMinutes, dailyLimit };
  await Availability.updateOne({ provider }, { $set: settings }, { upsert: true, runValidators: true });
  await syncProviderOpportunities(provider);
  res.json({ settings });
});

router.get("/templates", async (req, res) => {
  const plan = await Availability.findOne({ provider: req.user._id }).select("+quoteTemplates");
  res.json({ templates: plan?.quoteTemplates || [] });
});

router.post("/templates", async (req, res) => {
  const { label, proposal, price, estimatedDurationMinutes: duration, warrantyDays = 0 } = req.body || {};
  if (typeof label !== "string" || !label.trim() || label.length > 60 ||
      typeof proposal !== "string" || !proposal.trim() || proposal.length > 3000 ||
      !Number.isFinite(price) || price < 1 || !Number.isInteger(duration) || duration < 15 || duration > 1440 ||
      !Number.isInteger(warrantyDays) || warrantyDays < 0 || warrantyDays > 365)
    return res.status(400).json({ message: "Enter a template name, price, duration and proposal." });
  const provider = req.user._id;
  await Availability.updateOne({ provider }, { $setOnInsert: { provider } }, { upsert: true });
  const plan = await Availability.findOneAndUpdate({ provider, "quoteTemplates.19": { $exists: false } },
    { $push: { quoteTemplates: { label: label.trim(), proposal: proposal.trim(), price,
      estimatedDurationMinutes: duration, warrantyDays } } }, { returnDocument: "after" }).select("+quoteTemplates");
  if (!plan) return res.status(409).json({ message: "Remove a template before saving more than 20." });
  res.json({ templates: plan.quoteTemplates });
});

router.delete("/templates/:id", async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(400);
  await Availability.updateOne({ provider: req.user._id }, { $pull: { quoteTemplates: { _id: req.params.id } } });
  res.sendStatus(204);
});

export default router;

import { requireAccess } from "../utils/adminAccess.js";
import mongoose from "mongoose";
import { matches, outcomes } from "../services/providerMatches.js";
import { Router } from "express";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import { isValidLocationCoordinates } from "../utils/locationCoordinates.js";
import { SERVICE_AREAS } from "../utils/serviceOptions.js";

const pin = new mongoose.Schema({
  address: String, area: String, customArea: String, coordinates: { lat: Number, lng: Number },
}, { _id: false });
const Preferences = mongoose.model("CustomerPreferences", new mongoose.Schema({
  _id: mongoose.Schema.Types.ObjectId,
  providers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  addresses: { home: pin, office: pin, family: pin },
}));
const router = Router();
router.get("/outcomes", protect, authorizeRoles("admin"), requireAccess("matching"), outcomes);
router.use(protect, authorizeRoles("customer"));
router.get("/matches/:id", matches);
const active = { role: "provider", providerVerification: "approved", isActive: true };

router.get("/", async (req, res) => {
  const preferences = await Preferences.findById(req.user._id)
    .populate({ path: "providers", match: active, select: "name" }).lean();
  res.set("Cache-Control", "no-store").json({
    providers: preferences?.providers || [], addresses: preferences?.addresses || {},
  });
});

async function favourite(req, res) {
  const id = req.params.id;
  const save = req.method === "PUT";
  if (!mongoose.isObjectIdOrHexString(id) || (save && !await User.exists({ _id: id, ...active })))
    return res.status(404).json({ message: "Provider unavailable." });
  await Preferences.updateOne({ _id: req.user._id },
    { [save ? "$addToSet" : "$pull"]: { providers: id } }, { upsert: save });
  res.sendStatus(204);
}
router.route("/providers/:id").put(favourite).delete(favourite);

async function addressSlot(req, res) {
  const { label } = req.params;
  if (!["home", "office", "family"].includes(label)) return res.sendStatus(400);
  const key = "addresses." + label;
  const owner = { _id: req.user._id };
  if (req.method === "DELETE") {
    await Preferences.updateOne(owner, { $unset: { [key]: 1 } });
  } else {
    const { address, area, customArea, coordinates } = req.body || {};
    if (typeof address !== "string" || !address.trim() || address.length > 500 ||
        !SERVICE_AREAS.includes(area) || !coordinates || !isValidLocationCoordinates(coordinates) ||
        (customArea != null && (typeof customArea !== "string" || !customArea.trim() || customArea.length > 100)))
      return res.status(400).json({ message: "Check the address, area and map pin." });
    await Preferences.updateOne(owner, { $set: { [key]: {
      address: address.trim(), area, customArea: customArea?.trim() || null,
      coordinates: { lat: coordinates.lat, lng: coordinates.lng },
    } } }, { upsert: true });
  }
  res.sendStatus(204);
}
router.route("/addresses/:label").put(addressSlot).delete(addressSlot);

router.get("/prices", async (req, res) => {
  const { category, area } = req.query;
  if (typeof category !== "string" || !SERVICE_AREAS.includes(area)) return res.sendStatus(400);
  const [range] = await Booking.aggregate([
    { $match: { status: "completed", jobCategory: category, serviceArea: area, agreedPrice: { $gt: 0 } } },
    { $sort: { startTime: -1 } }, { $limit: 50 },
    { $group: { _id: null, prices: { $push:"$agreedPrice" }, low: { $min: "$agreedPrice" }, high: { $max: "$agreedPrice" }, count: { $sum: 1 } } },
    { $match: { count: { $gte: 3 } } },
  ]);
  let values = range?.prices;
  if (range) delete range.prices;
  if (!values) {
    const rates = await User.aggregate([
      {$match:{...active,serviceAreas:area,serviceCategories:category}},
      {$unwind:"$serviceCharges"},
      {$match:{"serviceCharges.category":category,"serviceCharges.unit":"per job","serviceCharges.amount":{$gt:0}}},
      {$limit:50},{$project:{amount:"$serviceCharges.amount"}},
    ]);
    values = rates.map(r=>r.amount);
  }
  values.sort((a,b)=>a-b);
  const mid = Math.floor(values.length/2);
  const estimate = values.length ? {
    amount:Math.round((values[mid]+values[Math.floor((values.length-1)/2)])/2),
    count:values.length,source:range ? "jobs" : "rates",
  } : null;
  res.json({range:range || null,estimate});
});
export default router;

import mongoose from "mongoose";
import { SERVICE_AREAS, SERVICE_CATEGORIES } from "../utils/serviceOptions.js";
export const Config = mongoose.model("MarketplaceConfig", new mongoose.Schema({
  key: { type: String, unique: true },
  areas: [String], categories: [String], archivedAreas: [String], archivedCategories: [String],
  maintenance:Boolean, instantEnabled:Boolean, couponsEnabled:Boolean,
  announcement: String, version: { type: Number, default: 0 },
}));
const defaults = { areas: [...SERVICE_AREAS], categories: [...SERVICE_CATEGORIES] };
let cache, expires = 0;
export async function refreshCatalogue() {
  if (cache && expires > Date.now()) return cache;
  const config = await Config.findOne({ key: "main" }).lean() || await Config.findOneAndUpdate({ key: "main" }, { $setOnInsert: defaults },
    { upsert: true, returnDocument: "after" }).lean();
  if (cache && cache.version > config.version) return cache;
  cache = config;
  expires = Date.now() + 30000;
  // Preserve validation for historical profiles and requests after archiving.
  for (const [options, list] of [[SERVICE_AREAS,config.areas],[SERVICE_CATEGORIES,config.categories]]) {
    for (const name of list) if (!options.includes(name)) options.push(name);
  }
  return config;
}

export function acceptsNewJob({ category, area }) {
  return !cache || (cache.categories.includes(String(category).trim()) && !cache.archivedCategories.includes(String(category).trim())
    && !cache.archivedAreas.includes(area));
}

export const invalidateCatalogue = () => { expires = 0; };

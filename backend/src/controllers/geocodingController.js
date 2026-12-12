import {
  reverseGeocode,
  searchAddresses,
} from "../services/nominatimService.js";
import { toLocationCoordinates } from "../utils/locationCoordinates.js";

export const searchAddressesController = async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (query.length < 3 || query.length > 200) {
    return res.status(400).json({
      success: false,
      message: "Search text must be between 3 and 200 characters.",
    });
  }

  try {
    const locations = await searchAddresses(query);
    return res.status(200).json({ success: true, locations });
  } catch (error) {
    console.error("Address search failed:", error.message);
    return res.status(502).json({
      success: false,
      message: "Address search is temporarily unavailable. Please try again.",
    });
  }
};

export const reverseGeocodeController = async (req, res) => {
  const coordinates = toLocationCoordinates(req.query.lat, req.query.lon);
  if (!coordinates) {
    return res.status(400).json({
      success: false,
      message: "Valid latitude and longitude are required.",
    });
  }

  try {
    const location = await reverseGeocode(coordinates);
    if (!location) {
      return res.status(404).json({
        success: false,
        message: "No address was found for this map location.",
      });
    }
    return res.status(200).json({ success: true, location });
  } catch (error) {
    console.error("Reverse geocoding failed:", error.message);
    return res.status(502).json({
      success: false,
      message: "Unable to find an address for this map location.",
    });
  }
};
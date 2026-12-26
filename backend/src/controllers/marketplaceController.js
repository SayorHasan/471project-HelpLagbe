import { findMarketplaceRequestsForProvider } from "../utils/marketplaceRequests.js";

// GET /api/marketplace/requests
export const getMarketplaceRequests = async (req, res) => {
  try {
    res.set("Cache-Control", "private, no-store");
    const { needsProfile, hasAvailability, results } =
      await findMarketplaceRequestsForProvider(req.user);

    if (needsProfile) {
      return res.status(200).json({
        success: true,
        count: 0,
        serviceRequests: [],
        message:
          "Add your service categories and service areas in your profile to see matching requests.",
      });
    }

    return res.status(200).json({
      success: true,
      count: results.length,
      serviceRequests: results,
      message: hasAvailability
        ? ""
        : "Set your working days and hours in My Schedule to see matching requests.",
    });
  } catch (error) {
    console.error("Get marketplace requests error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load marketplace requests.",
    });
  }
};

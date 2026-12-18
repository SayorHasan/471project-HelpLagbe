import ServiceRequest from "../models/ServiceRequest.js";
import Quotation from "../models/Quotation.js";
import { providerRequestVisibility } from "../utils/directRequests.js";

export const getMarketplaceRequests = async (req, res) => {
  try {
    const provider = req.user;
    const categories = provider.serviceCategories || [];
    const areas = provider.serviceAreas || [];

    if (categories.length === 0 || areas.length === 0) {
      return res.status(200).json({
        success: true,
        count: 0,
        serviceRequests: [],
        message:
          "Add your service categories and service areas in your profile to see matching requests.",
      });
    }

    const serviceRequests = await ServiceRequest.find({
      status: "active",
      preferredStart: { $gt: new Date() },
      category: { $in: categories },
      area: { $in: areas },
      ...providerRequestVisibility(provider._id),
    })
      .populate("customer", "name")
      .sort({ preferredStart: 1, createdAt: -1 });

    const requestIds = serviceRequests.map((request) => request._id);

    const myQuotations = await Quotation.find({
      provider: provider._id,
      request: { $in: requestIds },
    });

    const results = serviceRequests.map((request) => {
      const myQuotation = myQuotations.find(
        (quotation) => quotation.request.toString() === request._id.toString()
      );

      return {
        ...request.toObject(),
        alreadyQuoted: Boolean(myQuotation),
        myQuotation: myQuotation || null,
      };
    });

    return res.status(200).json({
      success: true,
      count: results.length,
      serviceRequests: results,
    });
  } catch (error) {
    console.error("Get marketplace requests error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load marketplace requests.",
    });
  }
};
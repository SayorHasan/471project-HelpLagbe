import ServiceRequest from "../models/ServiceRequest.js";
import Quotation from "../models/Quotation.js";
import Availability from "../models/Availability.js";
import { providerRequestVisibility } from "../utils/directRequests.js";
import {
  getProviderBusyBookings,
  isProviderFreeForRequest,
} from "../utils/providerAvailability.js";
import { buildAreaMatchCondition } from "../utils/areaMatching.js";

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
      area: buildAreaMatchCondition(areas),
      ...providerRequestVisibility(provider._id),
    })
      .populate("customer", "name")
      .sort({ preferredStart: 1, createdAt: -1 });

    const [availability, busyBookings] = await Promise.all([
      Availability.findOne({ provider: provider._id }).lean(),
      getProviderBusyBookings([provider._id]),
    ]);

    const requestIds = serviceRequests.map((request) => request._id);

    const myQuotations = await Quotation.find({
      provider: provider._id,
      request: { $in: requestIds },
    });

    const results = serviceRequests
      .filter((request) => {
        const alreadyQuoted = myQuotations.some(
          (quotation) => quotation.request.toString() === request._id.toString()
        );
        return (
          alreadyQuoted ||
          request.targetProvider ||
          isProviderFreeForRequest(availability, busyBookings, request)
        );
      })
      .map((request) => {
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
      message: availability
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
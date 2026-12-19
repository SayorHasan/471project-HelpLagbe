import ServiceRequest from "../models/ServiceRequest.js";
import Quotation from "../models/Quotation.js";
import Availability from "../models/Availability.js";
import { providerRequestVisibility } from "./directRequests.js";
import {
  getProviderBusyBookings,
  isProviderFreeForRequest,
} from "./providerAvailability.js";
import { buildAreaMatchCondition } from "./areaMatching.js";

// The one place that decides which active requests a provider may see:
// category + service area + direct-request visibility + availability.
// Used by Find Requests and by the sidebar count so they cannot disagree.
export const findMarketplaceRequestsForProvider = async (
  provider,
  { populateCustomer = true } = {}
) => {
  const categories = provider.serviceCategories || [];
  const areas = provider.serviceAreas || [];

  if (categories.length === 0 || areas.length === 0) {
    return { needsProfile: true, hasAvailability: false, results: [] };
  }

  let query = ServiceRequest.find({
    status: "active",
    preferredStart: { $gt: new Date() },
    category: { $in: categories },
    area: buildAreaMatchCondition(areas),
    ...providerRequestVisibility(provider._id),
  }).sort({ preferredStart: 1, createdAt: -1 });
  if (populateCustomer) query = query.populate("customer", "name");
  const serviceRequests = await query;

  const [availability, busyBookings] = await Promise.all([
    Availability.findOne({ provider: provider._id }).lean(),
    getProviderBusyBookings([provider._id]),
  ]);

  const myQuotations = await Quotation.find({
    provider: provider._id,
    request: { $in: serviceRequests.map((request) => request._id) },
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

  return {
    needsProfile: false,
    hasAvailability: Boolean(availability),
    results,
  };
};

import User from "../models/User.js";
import { conflicts, reachable } from "./jobFit.js";
import Availability from "../models/Availability.js";
import Booking from "../models/Booking.js";
import checkProviderAvailability from "./checkProviderAvailability.js";

const getRequestTimes = (serviceRequest) => {
  const start = new Date(serviceRequest.preferredStart);
  const durationMinutes = serviceRequest.estimatedDurationMinutes || 60;
  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
  return { start, end };
};

export const isProviderFreeForRequest = (availability, providerBookings, serviceRequest, provider) => {
  const { start, end } = getRequestTimes(serviceRequest);

  if (!checkProviderAvailability(availability, start, end).available) {
    return false;
  }

  return reachable(availability, provider, serviceRequest) && !conflicts(availability, providerBookings, start, end);
};

export const getProviderBusyBookings = (providerIds, session = null, exclude = null) => {
  const query = Booking.find({
    provider: { $in: providerIds },
    ...(exclude && { _id: { $ne: exclude } }),
    status: { $in: ["confirmed", "in-progress", "completed"] },
    endTime: { $gt: new Date(Date.now() - 86400000) },
  });
  if (session) query.session(session);
  return query.select("provider startTime endTime status").lean();
};

export const filterAvailableProviders = async (providerIds, serviceRequest) => {
  if (providerIds.length === 0) return [];

  const [availabilities, bookings, providers] = await Promise.all([
    Availability.find({ provider: { $in: providerIds } }).lean(),
    getProviderBusyBookings(providerIds),
    User.find({ _id: { $in: providerIds } }).select("serviceLocation").lean(),
  ]);

  return providerIds.filter((providerId) => {
    const id = providerId.toString();
    const availability = availabilities.find(
      (record) => record.provider.toString() === id
    );
    const providerBookings = bookings.filter(
      (booking) => booking.provider.toString() === id
    );
    return isProviderFreeForRequest(availability, providerBookings, serviceRequest, providers.find(p => String(p._id) === id));
  });
};

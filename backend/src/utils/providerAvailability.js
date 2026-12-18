import Availability from "../models/Availability.js";
import Booking from "../models/Booking.js";
import checkProviderAvailability from "./checkProviderAvailability.js";

const getRequestTimes = (serviceRequest) => {
  const start = new Date(serviceRequest.preferredStart);
  const durationMinutes = serviceRequest.estimatedDurationMinutes || 60;
  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
  return { start, end };
};

export const isProviderFreeForRequest = (availability, providerBookings, serviceRequest) => {
  const { start, end } = getRequestTimes(serviceRequest);

  if (!checkProviderAvailability(availability, start, end).available) {
    return false;
  }

  const hasBookingClash = providerBookings.some(
    (booking) => new Date(booking.startTime) < end && new Date(booking.endTime) > start
  );
  return !hasBookingClash;
};

export const getProviderBusyBookings = (providerIds) =>
  Booking.find({
    provider: { $in: providerIds },
    status: { $in: ["confirmed", "in-progress"] },
    endTime: { $gt: new Date() },
  })
    .select("provider startTime endTime")
    .lean();

export const filterAvailableProviders = async (providerIds, serviceRequest) => {
  if (providerIds.length === 0) return [];

  const [availabilities, bookings] = await Promise.all([
    Availability.find({ provider: { $in: providerIds } }).lean(),
    getProviderBusyBookings(providerIds),
  ]);

  return providerIds.filter((providerId) => {
    const id = providerId.toString();
    const availability = availabilities.find(
      (record) => record.provider.toString() === id
    );
    const providerBookings = bookings.filter(
      (booking) => booking.provider.toString() === id
    );
    return isProviderFreeForRequest(availability, providerBookings, serviceRequest);
  });
};

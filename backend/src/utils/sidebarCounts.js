import ServiceRequest from "../models/ServiceRequest.js";
import Quotation from "../models/Quotation.js";
import Booking from "../models/Booking.js";
import Complaint from "../models/Complaint.js";
import User from "../models/User.js";
import { findMarketplaceRequestsForProvider } from "./marketplaceRequests.js";
import {
  canRespondToQuotation,
  canSubmitQuotationRevision,
} from "./quotationOffers.js";

// Statuses come from the models: Booking.status, ServiceRequest.status,
// Complaint.status and Quotation.status.
export const OPEN_BOOKING_STATUSES = ["confirmed", "in-progress"];
export const UNRESOLVED_COMPLAINT_STATUSES = ["open", "in-review"];
const QUOTATION_STATUSES_TO_CHECK = ["pending", "counter_declined", "terms_updated"];

export const getAdminQueueCounts = async () => {
  const [pendingVerifications, complaints] = await Promise.all([
    User.countDocuments({
      role: "provider",
      providerVerification: "pending",
      isActive: true,
    }),
    Complaint.countDocuments({ status: { $in: UNRESOLVED_COMPLAINT_STATUSES } }),
  ]);
  return { pendingVerifications, complaints };
};

export const EMPTY_SIDEBAR_COUNTS = Object.freeze({
  requests: 0,
  quotations: 0,
  bookings: 0,
  complaints: 0,
  unreadMessages: 0,
});

// A provider's quotation needs attention when it is their turn: the customer
// countered and the provider may answer, or the customer declined and the
// provider may still send a revised offer. Same rules the negotiation screens use.
export const quotationNeedsProviderAttention = (
  quotation,
  serviceRequest,
  provider,
  now = new Date()
) =>
  canRespondToQuotation({ quotation, serviceRequest, user: provider }) ||
  canSubmitQuotationRevision(quotation, serviceRequest, now);

const countProviderQuotationsNeedingAttention = async (provider) => {
  const quotations = await Quotation.find({
    provider: provider._id,
    status: { $in: QUOTATION_STATUSES_TO_CHECK },
  })
    .select("provider request status offers price revisionCount createdAt")
    .lean();
  if (!quotations.length) return 0;

  const requests = await ServiceRequest.find({
    _id: { $in: quotations.map((quotation) => quotation.request) },
  })
    .select("customer status progressStatus preferredStart")
    .lean();
  const requestsById = new Map(
    requests.map((request) => [String(request._id), request])
  );

  return quotations.filter((quotation) => {
    const serviceRequest = requestsById.get(String(quotation.request));
    return (
      serviceRequest &&
      quotationNeedsProviderAttention(quotation, serviceRequest, provider)
    );
  }).length;
};

// `getUnreadSummary` is the existing unread-message logic, passed in so this
// file does not duplicate it.
export const getSidebarCounts = async (user, { getUnreadSummary }) => {
  const userId = user._id;
  const complaintFilter = {
    $or: [{ complainant: userId }, { againstUser: userId }],
    status: { $in: UNRESOLVED_COMPLAINT_STATUSES },
  };

  if (user.role === "customer") {
    const [requests, bookings, complaints, unread] = await Promise.all([
      ServiceRequest.countDocuments({ customer: userId, status: "active" }),
      Booking.countDocuments({
        customer: userId,
        status: { $in: OPEN_BOOKING_STATUSES },
      }),
      Complaint.countDocuments(complaintFilter),
      getUnreadSummary(userId),
    ]);

    return {
      requests,
      quotations: 0, // customers have no quotation badge
      bookings,
      complaints,
      unreadMessages: unread.totalUnread,
    };
  }

  if (user.role === "provider") {
    // Pending/rejected providers cannot use these features yet.
    if (user.providerVerification !== "approved") {
      return { ...EMPTY_SIDEBAR_COUNTS };
    }

    const [matching, quotations, bookings, complaints, unread] =
      await Promise.all([
        findMarketplaceRequestsForProvider(user, { populateCustomer: false }),
        countProviderQuotationsNeedingAttention(user),
        Booking.countDocuments({
          provider: userId,
          status: { $in: OPEN_BOOKING_STATUSES },
        }),
        Complaint.countDocuments(complaintFilter),
        getUnreadSummary(userId),
      ]);

    return {
      requests: matching.results.filter((request) => !request.alreadyQuoted)
        .length,
      quotations,
      bookings,
      complaints,
      unreadMessages: unread.totalUnread,
    };
  }

  if (user.role === "admin") {
    return { ...EMPTY_SIDEBAR_COUNTS, ...await getAdminQueueCounts() };
  }

  return { ...EMPTY_SIDEBAR_COUNTS };
};

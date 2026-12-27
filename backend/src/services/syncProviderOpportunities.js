import User from "../models/User.js";
import Notification from "../models/Notification.js";
import { findMarketplaceRequestsForProvider } from "../utils/marketplaceRequests.js";
import { refreshProviderOpportunities } from "../realtime.js";

const localTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short",
});

export async function syncProviderOpportunities(providerId, previousRooms) {
  let provider;
  try {
    provider = await User.findById(providerId).select(
      "_id role isActive providerVerification serviceAreas serviceCategories"
    );
    if (provider?.role !== "provider" || !provider.isActive ||
        provider.providerVerification !== "approved") return;

    const { results } = await findMarketplaceRequestsForProvider(provider, {
      populateCustomer: false, forNotification: true,
    });
    if (!results.length) return;

    const now = new Date();
    // Match read notices too. A repeated save must never reset readAt or
    // move an existing notification to the top of the bell.
    await Notification.bulkWrite(results.map((request) => ({
      updateOne: {
        filter: { recipient: provider._id, requestId: request._id, type: "new-job-available" },
        update: {
          $setOnInsert: {
            title: request.urgent ? "Urgent repair request" : "New matching job available",
            message: `${request.category} in ${request.customArea || request.area} on ${localTime.format(request.preferredStart)} (Dhaka time).`,
            targetPath: `/provider/requests?requestId=${request._id}`,
            createdAt: now,
            updatedAt: now,
            readAt: null,
          },
        },
        upsert: true,
        timestamps: false,
      },
    })), { ordered: false });
  } catch (error) {
    // The settings write already committed. A later save can retry the sync.
    console.error("Provider opportunity sync failed", error);
  } finally {
    // One invalidation per batch avoids opening the bell and marking jobs read.
    refreshProviderOpportunities(provider || { _id: providerId }, previousRooms);
  }
}

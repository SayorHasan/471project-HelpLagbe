import { can } from "../utils/adminAccess.js";
import { conflicts } from "../utils/jobFit.js";
import { getProviderBusyBookings } from "../utils/providerAvailability.js";
import { validateSearchFilters } from "../utils/searchFilterValidation.js";
import mongoose from "mongoose";
import Availability from "../models/Availability.js";
import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import User from "../models/User.js";
import checkProviderAvailability from "../utils/checkProviderAvailability.js";

import {
  professionalSearchScore,
  searchWords,
} from "../utils/professionalSearch.js";
import { paginationMetadata, parsePagination } from "../utils/pagination.js";
import { collectPaginatedCandidates } from "../utils/paginatedCandidateScan.js";
import { buildAreaMatchCondition } from "../utils/areaMatching.js";
import { directoryFilters } from "../utils/directoryFilters.js";

async function completedJobCounts(ids) {
  if (!ids.length) return new Map();
  const rows = await Booking.aggregate([
    { $match: { provider: { $in: ids }, status: "completed" } },
    { $group: { _id: "$provider", count: { $sum: 1 } } },
  ]);
  return new Map(rows.map(row => [String(row._id), row.count]));
}

const getRatingSummaries = async (providerIds) => {
  if (providerIds.length === 0) return new Map();

  const ratings = await Review.aggregate([
    { $match: { provider: { $in: providerIds } } },
    {
      $group: {
        _id: "$provider",
        averageRating: { $avg: "$rating" },
        reviewCount: { $sum: 1 },
      },
    },
  ]);

  return new Map(
    ratings.map((rating) => [rating._id.toString(), rating])
  );
};

const enrichProfessionals = async (
  candidates,
  { minimumRating, availableNow, now, availabilityWindowEnd }
) => {
  if (candidates.length === 0) return [];

  const providerIds = candidates.map((provider) => provider._id);
  const [availabilityRecords, ratingsByProvider, activeBookings] =
    await Promise.all([
      Availability.find({ provider: { $in: providerIds } }).lean(),
      getRatingSummaries(providerIds),
      getProviderBusyBookings(providerIds),
    ]);

  const availabilityByProvider = new Map(
    availabilityRecords.map((record) => [record.provider.toString(), record])
  );
  const bookingsByProvider = new Map();
  for (const booking of activeBookings) {
    const providerId = booking.provider.toString();
    const providerBookings = bookingsByProvider.get(providerId) || [];
    providerBookings.push(booking);
    bookingsByProvider.set(providerId, providerBookings);
  }

  return candidates
    .map((provider) => {
      const providerId = provider._id.toString();
      const rating = ratingsByProvider.get(providerId);
      const scheduleCheck = checkProviderAvailability(
        availabilityByProvider.get(providerId),
        now,
        availabilityWindowEnd
      );
      const schedule = availabilityByProvider.get(providerId);
      const hasBookingConflict = schedule?.online === false ||
        conflicts(schedule, bookingsByProvider.get(providerId) || [], now, availabilityWindowEnd);

      return {
        ...provider.toObject(),
        rating: {
          averageRating: rating?.averageRating || 0,
          reviewCount: rating?.reviewCount || 0,
        },
        availability: {
          available: scheduleCheck.available && !hasBookingConflict,
          message: hasBookingConflict
            ? "Provider is offline or unavailable during this time."
            : scheduleCheck.message,
        },
      };
    })
    .filter(
      (provider) =>
        provider.rating.averageRating >= minimumRating &&
        (availableNow !== "true" || provider.availability.available)
    );
};

// MODULE 1: GET /api/professionals?keyword=&category=&area=&minExperience=
export const searchProfessionals = async (req, res) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({
        success: false,
        message: pagination.error,
      });
    }

    const {
      keyword,
      category,
      area,
      minExperience,
      minRating,
      availableNow: requestedNow,
    } = req.query;
    const availableNow = req.query.start ? "true" : requestedNow;

    const minimumRating =
      minRating === undefined || minRating === "" ? 0 : Number(minRating);
    if (
      !Number.isFinite(minimumRating) ||
      minimumRating < 0 ||
      minimumRating > 5
    ) {
      return res.status(400).json({
        success: false,
        message: "Minimum rating must be between 0 and 5.",
      });
    }

    if (
      requestedNow !== undefined &&
      requestedNow !== "true" &&
      requestedNow !== "false"
    ) {
      return res.status(400).json({
        success: false,
        message: "Availability filter must be true or false.",
      });
    }

    const filterError = validateSearchFilters({ category, area });
    if (filterError) {
      return res.status(400).json({ success: false, message: filterError });
    }

    const directory = directoryFilters(req.query);
    if (directory.error) return res.status(400).json({ success: false, message: directory.error });
    // Only show verified, active providers
    const filter = {
      ...directory.filter,
      role: "provider",
      providerVerification: "approved",
      isActive: true,
    };

    if (category?.trim()) filter.serviceCategories = category.trim();
    if (area) filter.serviceAreas = buildAreaMatchCondition(area);

    if (minExperience !== undefined && minExperience !== "") {
      const years = Number(minExperience);
      if (!Number.isFinite(years) || years < 0) {
        return res.status(400).json({ success: false, message: "Invalid experience value." });
      }
      filter.experienceYears = { $gte: years };
    }

    if (keyword !== undefined && (typeof keyword !== "string" || keyword.length > 100)) {
      return res.status(400).json({
        success: false, message: "Search keyword must be text of at most 100 characters.",
      });
    }

    // The public directory preview needs completed work, but no portfolios,
    // private contact details, or live calendar checks.
    if (req.query.view === "home" && !directory.score && area && !keyword && !minimumRating && availableNow !== "true") {
      const [providers, total] = await Promise.all([
        User.find(filter)
          .select("name profileImage serviceCategories serviceAreas serviceCharges")
          .sort({ _id: 1 }).skip(pagination.skip).limit(pagination.limit).lean(),
        User.countDocuments(filter),
      ]);
      const ids = providers.map((provider) => provider._id);
      const [ratings, jobs] = await Promise.all([
        getRatingSummaries(ids),
        completedJobCounts(ids),
      ]);
      const professionals = providers.map((provider) => {
        const id = String(provider._id);
        const rating = ratings.get(id);
        return {
          ...provider,
          completedJobs: jobs.get(id) || 0,
          rating: { averageRating: rating?.averageRating || 0, reviewCount: rating?.reviewCount || 0 },
        };
      });
      return res.json({
        success: true, professionals, count: total,
        ...paginationMetadata(pagination.page, pagination.limit, total),
      });
    }

    const { from: now, end: availabilityWindowEnd } = directory;
    const queryCandidates = () =>
      User.find(filter)
        .select("name profileImage skills experienceYears serviceCategories serviceAreas serviceCharges servicePackages portfolioImages")
        .sort({ experienceYears: -1, name: 1, _id: 1 });
    const shouldRank = Boolean(keyword?.trim());
    const canPaginateInDatabase =
      !shouldRank && !directory.score && minimumRating === 0 && availableNow !== "true";

    let paginatedProfessionals;
    let total;
    if (canPaginateInDatabase) {
      const [candidates, candidateTotal] = await Promise.all([
        queryCandidates()
          .skip(pagination.skip)
          .limit(pagination.limit),
        User.countDocuments(filter),
      ]);
      paginatedProfessionals = await enrichProfessionals(candidates, {
        minimumRating,
        availableNow,
        now,
        availabilityWindowEnd,
      });
      total = candidateTotal;
    } else {
      const terms = searchWords(keyword);
      const result = await collectPaginatedCandidates({
        createCursor: () => queryCandidates().cursor({ batchSize: 100 }),
        filterBatch: (batch) => {
          const rankingCandidates = shouldRank
            ? batch.filter(
                (provider) => professionalSearchScore(provider, terms) > 0
              )
            : batch;
          return enrichProfessionals(rankingCandidates, {
            minimumRating,
            availableNow,
            now,
            availabilityWindowEnd,
          });
        },
        score: directory.score ?? (shouldRank
          ? (provider) => professionalSearchScore(provider, terms)
          : undefined),
        skip: pagination.skip,
        limit: pagination.limit,
      });
      paginatedProfessionals = result.items;
      total = result.total;
    }

    const jobs = await completedJobCounts(paginatedProfessionals.map(pro => pro._id));
    for (const pro of paginatedProfessionals) pro.completedJobs = jobs.get(String(pro._id)) || 0;
    const metadata = paginationMetadata(
      pagination.page,
      pagination.limit,
      total
    );

    return res.status(200).json({
      success: true,
      count: total,
      professionals: paginatedProfessionals,
      items: paginatedProfessionals,
      ...metadata,
    });
  } catch (error) {
    console.error("Search professionals error:", error);
    return res.status(500).json({ success: false, message: "Failed to search professionals." });
  }
};

// MODULE 1: GET /api/professionals/:id
export const getProfessionalById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid professional ID." });
    }

    const professionalId = new mongoose.Types.ObjectId(req.params.id);
    const ratingsByProvider = await getRatingSummaries([professionalId]);
    const rating = ratingsByProvider.get(professionalId.toString());

    const professional = await User.findOneAndUpdate(
      {
        _id: professionalId,
        role: "provider",
        providerVerification: "approved",
        isActive: true,
      },
      { $inc: { profileViews: 1 } },
      { returnDocument: "after", timestamps: false }
    ).select(
      "name profileImage phone skills experienceYears serviceCategories serviceAreas serviceCharges servicePackages portfolioImages createdAt profileViews"
    );

    if (!professional) {
      return res.status(404).json({ success: false, message: "Professional not found." });
    }

    const canViewPhone =
      (req.user && can(req.user,"users")) ||
      professional._id.toString() === req.user?._id?.toString() ||
      (req.user?.role === "customer" &&
        Boolean(
          await Booking.exists({
            customer: req.user._id,
            provider: professional._id,
            status: { $in: ["confirmed", "in-progress"] },
          })
        ));

    const reviews = await Review.find({ provider: professionalId })
      .select("customer rating comment createdAt")
      .populate("customer", "name")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      professional: {
        ...professional.toObject(),
        phone: canViewPhone ? professional.phone : null,
        reviews,
        rating: {
          averageRating: rating?.averageRating || 0,
          reviewCount: rating?.reviewCount || 0,
        },
      },
    });
  } catch (error) {
    console.error("Get professional error:", error);
    return res.status(500).json({ success: false, message: "Failed to load professional." });
  }
};

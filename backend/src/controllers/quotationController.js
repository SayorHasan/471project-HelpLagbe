
import mongoose from "mongoose";
import ServiceRequest from "../models/ServiceRequest.js";
import Quotation from "../models/Quotation.js";
import Availability from "../models/Availability.js";
import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import checkProviderAvailability from "../utils/checkProviderAvailability.js";
import {
  canRespondToQuotation,
  getQuotationOffers,
  getLatestQuotationOffer,
} from "../utils/quotationOffers.js";
import { emitToUsers } from "../realtime.js";

// Provider submits a quotation for an open service request
export const createQuotation = async (req, res) => {
  try {
    const { requestId } = req.params;
    const { price, estimatedDurationMinutes, proposal } = req.body;

    // Validate quotation details
    if (
      price === undefined ||
      !Number.isFinite(price) ||
      price < 1 ||
      !Number.isInteger(estimatedDurationMinutes) ||
      estimatedDurationMinutes < 15 ||
      estimatedDurationMinutes > 1440 ||
      !proposal?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid price, duration, and proposal.",
      });
    }

    // Find the requested service
    const serviceRequest = await ServiceRequest.findById(requestId);

    if (!serviceRequest) {
      return res.status(404).json({
        success: false,
        message: "Service request not found.",
      });
    }

    // Only open requests can receive quotations
    if (
      serviceRequest.status !== "active" ||
      serviceRequest.preferredStart <= new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "This service request is no longer available.",
      });
    }

    // Check whether this provider already submitted a quotation
    const existingQuotation = await Quotation.findOne({
      request: requestId,
      provider: req.user._id,
    });

    if (existingQuotation) {
      return res.status(409).json({
        success: false,
        message: "You have already submitted a quotation for this request.",
      });
    }

    const session = await mongoose.startSession();
    let quotation;
    try {
      await session.withTransaction(async () => {
        const currentRequest = await ServiceRequest.findOne({
          _id: serviceRequest._id,
          status: "active",
        }).session(session);
        if (!currentRequest) {
          const error = new Error("This service request is no longer available.");
          error.statusCode = 400;
          throw error;
        }

        const requestProgress =
          currentRequest.progressStatus || "requested";
        const requestHistory = currentRequest.statusHistory?.length
          ? currentRequest.statusHistory
          : [
              {
                status: "requested",
                changedAt: currentRequest.createdAt || new Date(),
                changedBy: currentRequest.customer,
              },
            ];
        const [createdQuotation] = await Quotation.create(
          [
            {
              request: requestId,
              provider: req.user._id,
              price,
              estimatedDurationMinutes,
              proposal: proposal.trim(),
              offers: [
                {
                  price,
                  proposedBy: req.user._id,
                  createdAt: new Date(),
                },
              ],
              progressStatus: requestProgress,
              statusHistory: requestHistory,
            },
          ],
          { session }
        );
        quotation = createdQuotation;

        if (requestProgress === "requested") {
          const changedAt = new Date();
          const nextHistory = [
            ...requestHistory,
            {
              status: "quotation-received",
              changedAt,
              changedBy: req.user._id,
            },
          ];
          const updatedRequest = await ServiceRequest.findOneAndUpdate(
            {
              _id: currentRequest._id,
              status: "active",
              $or: [
                { progressStatus: "requested" },
                { progressStatus: { $exists: false } },
              ],
            },
            {
              $set: {
                progressStatus: "quotation-received",
                statusHistory: nextHistory,
              },
            },
            { new: true, runValidators: true, session }
          );
          if (!updatedRequest) {
            const error = new Error(
              "The request status changed before the quotation could be submitted."
            );
            error.statusCode = 409;
            throw error;
          }

          await Quotation.updateMany(
            { request: currentRequest._id },
            {
              $set: {
                progressStatus: "quotation-received",
                statusHistory: updatedRequest.statusHistory,
              },
            },
            { session }
          );
        }

        quotation = await Quotation.findById(createdQuotation._id).session(
          session
        );
      });
    } finally {
      await session.endSession();
    }

    emitToUsers(
      [serviceRequest.customer, req.user._id],
      "quotation:updated",
      {
        requestId: serviceRequest._id.toString(),
        quotationId: quotation._id.toString(),
      }
    );

    return res.status(201).json({
      success: true,
      message: "Quotation submitted successfully.",
      quotation,
    });
  } catch (error) {
    // Handle duplicate submissions safely
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "You have already submitted a quotation for this request.",
      });
    }

    console.error("Create quotation error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Failed to submit quotation.",
    });
  }
};

export const createCounterOffer = async (req, res) => {
  const { quotationId } = req.params;
  const { price } = req.body;

  if (!mongoose.Types.ObjectId.isValid(quotationId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid quotation ID.",
    });
  }

  if (typeof price !== "number" || !Number.isFinite(price) || price < 1) {
    return res.status(400).json({
      success: false,
      message: "Please provide a valid price.",
    });
  }

  const session = await mongoose.startSession();
  let requestId;
  let customerId;
  let providerId;
  let updatedQuotation;

  try {
    await session.withTransaction(async () => {
      const quotation = await Quotation.findById(quotationId).session(session);
      if (!quotation) {
        const error = new Error("Quotation not found.");
        error.statusCode = 404;
        throw error;
      }

      const serviceRequest = await ServiceRequest.findById(
        quotation.request
      ).session(session);
      if (!serviceRequest) {
        const error = new Error("Service request not found.");
        error.statusCode = 404;
        throw error;
      }

      if (
        req.user.role === "provider" &&
        req.user.providerVerification !== "approved"
      ) {
        const error = new Error(
          "Only approved providers can negotiate quotations."
        );
        error.statusCode = 403;
        throw error;
      }

      if (
        !canRespondToQuotation({
          quotation,
          serviceRequest,
          user: req.user,
        })
      ) {
        const isParticipant =
          (req.user.role === "customer" &&
            serviceRequest.customer.toString() === req.user._id.toString()) ||
          (req.user.role === "provider" &&
            quotation.provider.toString() === req.user._id.toString());
        const error = new Error(
          isParticipant
            ? "Wait for the other participant to respond before making another offer."
            : "You are not authorized to negotiate this quotation."
        );
        error.statusCode = isParticipant ? 409 : 403;
        throw error;
      }

      const offers = getQuotationOffers(quotation);
      offers.push({
        price,
        proposedBy: req.user._id,
        createdAt: new Date(),
      });
      quotation.offers = offers;
      quotation.price = price;
      await quotation.save({ session });
      requestId = serviceRequest._id;
      customerId = serviceRequest.customer;
      providerId = quotation.provider;
      updatedQuotation = quotation;
    });

    emitToUsers(
      [customerId, providerId],
      "quotation:updated",
      {
        requestId: requestId.toString(),
        quotationId: updatedQuotation._id.toString(),
      }
    );

    return res.status(200).json({
      success: true,
      message: "Counteroffer submitted successfully.",
      quotation: updatedQuotation,
    });
  } catch (error) {
    console.error("Create counteroffer error:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Failed to submit counteroffer.",
    });
  } finally {
    await session.endSession();
  }
};

// Customer retrieves quotations for their own service request.
export const getRequestQuotations = async (req, res) => {
  try {
    const { requestId } = req.params;

    // Verify that the request belongs to this customer
    const serviceRequest = await ServiceRequest.findOne({
      _id: requestId,
      customer: req.user._id,
    });

    if (!serviceRequest) {
      return res.status(404).json({
        success: false,
        message: "Service request not found.",
      });
    }

    // Retrieve all quotations submitted for this request
    const quotations = await Quotation.find({
      request: requestId,
      status: { $in: ["pending", "accepted", "closed"] },
    })
      .populate(
        "provider",
        "name experienceYears skills serviceAreas portfolioImages"
      )
      .populate("offers.proposedBy", "name role")
      .sort({ price: 1, createdAt: 1 });

    const startTime = new Date(serviceRequest.preferredStart);

    const quotationResults = await Promise.all(
      quotations.map(async (quotation) => {
        const endTime = new Date(
          startTime.getTime() +
            quotation.estimatedDurationMinutes * 60 * 1000
        );

        let availability = null;

        if (quotation.provider?._id) {
          availability = await Availability.findOne({
            provider: quotation.provider._id,
          });
        }

        let availabilityCheck = checkProviderAvailability(
          availability,
          startTime,
          endTime
        );

        if (availabilityCheck.available) {
          const conflictingBooking = await Booking.findOne({
            provider: quotation.provider._id,
            status: { $in: ["confirmed", "in-progress"] },
            startTime: { $lt: endTime },
            endTime: { $gt: startTime },
          });

          if (conflictingBooking) {
            availabilityCheck = {
              available: false,
              message:
                "Provider already has a booking during this time.",
            };
          }
        }

        let providerRating = {
          averageRating: 0,
          reviewCount: 0,
        };

        if (quotation.provider?._id) {
          const ratingResult = await Review.aggregate([
            { $match: { provider: quotation.provider._id } },
            {
              $group: {
                _id: null,
                averageRating: { $avg: "$rating" },
                reviewCount: { $sum: 1 },
              },
            },
          ]);

          if (ratingResult[0]) {
            providerRating = ratingResult[0];
          }
        }

        return {
          ...quotation.toObject(),
          availability: availabilityCheck,
          providerRating,
        };
      })
    );

    return res.status(200).json({
      success: true,
      count: quotationResults.length,
      quotations: quotationResults,
    });
  } catch (error) {
    console.error("Get request quotations error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve quotations.",
    });
  }
};

export const getProviderQuotations = async (req, res) => {
  try {
    const quotations = await Quotation.find({
      provider: req.user._id,
      status: { $in: ["pending", "accepted", "closed"] },
    })
      .populate({
        path: "request",
        select:
          "requestId title category description preferredStart progressStatus statusHistory customer booking",
        populate: { path: "customer", select: "name" },
      })
      .populate("offers.proposedBy", "name role")
      .sort({ updatedAt: -1 });

    return res.status(200).json({
      success: true,
      count: quotations.length,
      quotations,
    });
  } catch (error) {
    console.error("Get provider quotations error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve your quotations.",
    });
  }
};

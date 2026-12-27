
import { conflicts, reachable } from "../utils/jobFit.js";
import { getProviderBusyBookings } from "../utils/providerAvailability.js";
import mongoose from "mongoose";
import ServiceRequest from "../models/ServiceRequest.js";
import Quotation from "../models/Quotation.js";
import Availability from "../models/Availability.js";
import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import User from "../models/User.js";
import { canProviderAccessRequest, providerRequestVisibility, providerMatchesRequest } from "../utils/directRequests.js";
import { emitRequestToProviders } from "../utils/requestRealtime.js";
import checkProviderAvailability from "../utils/checkProviderAvailability.js";
import {
  canRespondToQuotation,
  getQuotationOffers,
  getLatestQuotationOffer,
  isDifferentFromDeclinedPrice,
  isRequestOpenForRevision,
  MAX_QUOTATION_REVISIONS,
} from "../utils/quotationOffers.js";
import {
  emitToUsers,
} from "../realtime.js";
import {
  createNotifications,
  emitProviderNotifications,
} from "../utils/providerNotifications.js";
import { writeActiveRequestWithQuotationLock } from "../utils/requestWriteLock.js";
import { sendEmailToUsersSafely } from "../utils/emailNotifications.js";
import { buildEmailHtml } from "../utils/emailTemplates.js";
import { buildCounterOfferAlert } from "../utils/counterOfferAlerts.js";
import { getClientOrigin } from "../utils/clientOrigin.js";

// Provider submits a quotation for an open service request
export const createQuotation = async (req, res) => {
  try {
    const { requestId } = req.params;
    const warrantyDays = req.body.warrantyDays ?? 0;
    if (!Number.isInteger(warrantyDays) || warrantyDays < 0 || warrantyDays > 365)
      return res.status(400).json({ message: "Warranty must be between 0 and 365 whole days." });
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

    if (!canProviderAccessRequest(serviceRequest, req.user._id)) {
      return res.status(404).json({
        success: false,
        message: "Service request not found.",
      });
    }

    if (!providerMatchesRequest(req.user, serviceRequest)) {
      return res.status(403).json({ success: false, message: "This direct request does not match your current services." });
    }

    // Only open requests can receive quotations
    if (!isRequestOpenForRevision(serviceRequest)) {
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
    let quotationNotifications = [];
    try {
      await session.withTransaction(async () => {
        const currentRequest = await ServiceRequest.findOne({
          _id: serviceRequest._id,
          status: "active",
          progressStatus: { $nin: ["completed", "cancelled"] },
          preferredStart: { $gt: new Date() },
          ...providerRequestVisibility(req.user._id),
        }).session(session);
        if (!currentRequest) {
          const error = new Error("This service request is no longer available.");
          error.statusCode = 400;
          throw error;
        }

        if (!providerMatchesRequest(req.user, currentRequest)) {
          const error = new Error("This direct request does not match your current services.");
          error.statusCode = 403;
          throw error;
        }
        const schedule = await Availability.findOne({ provider: req.user._id }).session(session);
        const start = new Date(currentRequest.preferredStart);
        const end = new Date(+start + estimatedDurationMinutes * 60000);
        const origin = schedule?.radiusKm ? await User.findById(req.user._id).select("serviceLocation").session(session) : null;
        if (!reachable(schedule, origin, currentRequest) ||
            !checkProviderAvailability(schedule, start, end).available ||
            conflicts(schedule, await getProviderBusyBookings([req.user._id], session), start, end)) {
          throw Object.assign(new Error("Check your schedule, online status and travel settings."), { statusCode: 409 });
        }
        const requestLock = await writeActiveRequestWithQuotationLock({
          model: ServiceRequest,
          filter: {
            _id: currentRequest._id,
            progressStatus: { $nin: ["completed", "cancelled"] },
            preferredStart: { $gt: new Date() },
            ...providerRequestVisibility(req.user._id),
          },
          update: {},
          session,
        });
        if (!requestLock) {
          const error = new Error(
            "The service request changed before the quotation could be submitted."
          );
          error.statusCode = 409;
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
              warrantyDays,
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
        quotationNotifications = await createNotifications({
          entries: [
            {
              recipientId: currentRequest.customer,
              quotationId: createdQuotation._id,
              targetPath:
                `/customer/requests/${currentRequest._id}/quotations`,
              message:
                `${req.user.name || "A provider"} submitted a quotation of ৳${price}.`,
            },
          ],
          type: "quotation-received",
          title: "New quotation received",
          message: "A provider submitted a quotation for your request.",
          requestId: currentRequest._id,
          session,
          emit: false,
        });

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
            { returnDocument: "after", runValidators: true, session }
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

    emitProviderNotifications(quotationNotifications);
    emitToUsers(
      [serviceRequest.customer, req.user._id],
      "quotation:updated",
      {
        requestId: serviceRequest._id.toString(),
        quotationId: quotation._id.toString(),
        action: "created",
        eventAt: quotation.createdAt?.getTime() || Date.now(),
      }
    );
    emitToUsers(
      [serviceRequest.customer],
      "request:updated",
      {
        requestId: serviceRequest._id.toString(),
        status: "quotation-received",
      }
    );
    emitRequestToProviders(serviceRequest.targetProvider, {
      requestId: serviceRequest._id.toString(),
      status: "quotation-received",
    });

    const requestName =
      serviceRequest.title || serviceRequest.category;
    const quotationText =
      `A provider placed a bid for ${requestName} at BDT ${price}.`;
    await sendEmailToUsersSafely({
      userIds: [serviceRequest.customer],
      subject: "New bid received on HelpLagbe",
      text: `${quotationText} Open HelpLagbe to review it.`,
      html: buildEmailHtml({
        heading: "New bid received",
        message: quotationText,
        details: [
          { label: "Request", value: requestName },
          { label: "Bid price", value: `BDT ${price}` },
        ],
      }),
      event: "quotation.created",
      referenceIds: {
        requestId: serviceRequest._id.toString(),
        quotationId: quotation._id.toString(),
      },
    });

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
  const message =
    typeof req.body?.message === "string" ? req.body.message.trim() : "";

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
  if (message.length > 1500) {
    return res.status(400).json({
      success: false,
      message: "Offer message cannot exceed 1500 characters.",
    });
  }

  const session = await mongoose.startSession();
  let requestId;
  let customerId;
  let providerId;
  let updatedQuotation;
  let offerNotifications = [];
  let isRevision = false;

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

      isRevision =
        req.user.role === "provider" &&
        quotation.provider.toString() === req.user._id.toString() &&
        ["counter_declined", "terms_updated"].includes(quotation.status);

      if (isRevision) {
        if (
          serviceRequest.status !== "active" ||
          serviceRequest.preferredStart <= new Date()
        ) {
          const error = new Error(
            "This request is no longer open for revised offers."
          );
          error.statusCode = 409;
          throw error;
        }

        if (Number(quotation.revisionCount || 0) >= MAX_QUOTATION_REVISIONS) {
          const error = new Error(
            `You have reached the maximum of ${MAX_QUOTATION_REVISIONS} revised offers for this request.`
          );
          error.statusCode = 409;
          throw error;
        }
        if (!isDifferentFromDeclinedPrice(quotation, price)) {
          const error = new Error(
            "Choose a different price from the one the customer declined."
          );
          error.statusCode = 400;
          throw error;
        }

        const requestLock = await ServiceRequest.updateOne(
          {
            _id: serviceRequest._id,
            status: "active",
            progressStatus: { $nin: ["completed", "cancelled"] },
            preferredStart: { $gt: new Date() },
          },
          { $inc: { quotationRevisionVersion: 1 } },
          { session }
        );
        if (requestLock.modifiedCount !== 1) {
          const error = new Error(
            "This request is no longer open for revised offers."
          );
          error.statusCode = 409;
          throw error;
        }

        const offers = getQuotationOffers(quotation);
        offers.push({
          price,
          proposedBy: req.user._id,
          createdAt: new Date(),
          message,
        });
        quotation.offers = offers;
        quotation.price = price;
        quotation.proposal = message || quotation.proposal;
        quotation.status = "pending";
        quotation.revisionCount += 1;
        await quotation.save({ session });

        const provider = await User.findById(quotation.provider)
          .select("name")
          .session(session);
        const providerName = provider?.name || "The provider";
        const customerPath =
          `/customer/requests/${serviceRequest._id}/quotations`;
        const providerPath =
          `/provider/quotations?requestId=${serviceRequest._id}&quotationId=${quotation._id}`;
        offerNotifications = await createNotifications({
          entries: [
            {
              recipientId: serviceRequest.customer,
              quotationId: quotation._id,
              targetPath: customerPath,
              message: `${providerName} submitted a revised counter-offer of ৳${price}.`,
            },
            {
              recipientId: quotation.provider,
              quotationId: quotation._id,
              targetPath: providerPath,
              message: `Your revised counter-offer of ৳${price} was sent to the customer.`,
            },
          ],
          type: "quotation-revised",
          title: "Revised counter-offer submitted",
          message: `${providerName} submitted a revised counter-offer of ৳${price}.`,
          requestId: serviceRequest._id,
          session,
          emit: false,
        });
      } else if (
        quotation.status !== "pending" ||
        (req.user.role === "provider" &&
          quotation.provider.toString() !== req.user._id.toString())
      ) {
        const error = new Error(
          "Only an open quotation or your declined counter-offer can be updated."
        );
        error.statusCode = 409;
        throw error;
      }

      if (!isRevision) {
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
          message,
        });
        quotation.offers = offers;
        quotation.price = price;
        await quotation.save({ session });

        // In-app alert for the other participant (same content as the email).
        const alert = buildCounterOfferAlert({
          senderRole: req.user.role,
          senderName: req.user.name,
          price,
          requestId: serviceRequest._id,
          quotationId: quotation._id,
          customerId: serviceRequest.customer,
          providerId: quotation.provider,
        });
        offerNotifications = await createNotifications({
          entries: [
            {
              recipientId: alert.recipientId,
              quotationId: quotation._id,
              targetPath: alert.targetPath,
            },
          ],
          type: "quotation-counteroffer",
          title: alert.title,
          message: alert.message,
          requestId: serviceRequest._id,
          session,
          emit: false,
        });
      }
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
        action: isRevision ? "revised" : "counteroffer",
        senderRole: req.user.role,
        price: updatedQuotation.price,
        eventAt: getLatestQuotationOffer(updatedQuotation)?.createdAt?.getTime(),
      }
    );

    if (offerNotifications.length) {
      emitProviderNotifications(offerNotifications);
    }

    // Email the OTHER participant: the customer when the provider countered,
    // the provider when the customer countered.
    let clientOrigin = "";
    try {
      clientOrigin = getClientOrigin() || "";
    } catch {
      clientOrigin = "";
    }
    const alert = buildCounterOfferAlert({
      senderRole: req.user.role,
      senderName: req.user.name,
      price: updatedQuotation.price,
      isRevision,
      requestId,
      quotationId: updatedQuotation._id,
      customerId,
      providerId,
      clientOrigin,
    });
    await sendEmailToUsersSafely({
      userIds: [alert.recipientId],
      subject: alert.email.subject,
      text: `${alert.message}${
        alert.email.actionUrl ? ` Open it here: ${alert.email.actionUrl}` : " Open HelpLagbe to respond."
      }`,
      html: buildEmailHtml(alert.email),
      event: "quotation.counteroffer",
      referenceIds: {
        requestId: requestId.toString(),
        quotationId: updatedQuotation._id.toString(),
      },
    });

    return res.status(200).json({
      success: true,
      message: isRevision
        ? "Revised counter-offer submitted successfully."
        : "Counteroffer submitted successfully.",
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
      status: {
        $in: [
          "pending",
          "counter_declined",
          "terms_updated",
          "accepted",
          "closed",
        ],
      },
    })
      .populate(
        "provider",
        "name experienceYears skills serviceAreas serviceCategories serviceLocation portfolioImages isActive role providerVerification"
      )
      .populate("offers.proposedBy", "name role")
      .sort({ price: 1, createdAt: 1 });

    const startTime = new Date(serviceRequest.preferredStart);
    const providerIds = [
      ...new Map(
        quotations
          .map((quotation) => quotation.provider?._id)
          .filter(Boolean)
          .map((providerId) => [providerId.toString(), providerId])
      ).values(),
    ];
    const [availabilityRecords, ratingResults, conflictingBookings] =
      providerIds.length && Number.isFinite(startTime.getTime())
        ? await Promise.all([
            Availability.find({ provider: { $in: providerIds } }).lean(),
            Review.aggregate([
              { $match: { provider: { $in: providerIds } } },
              {
                $group: {
                  _id: "$provider",
                  averageRating: { $avg: "$rating" },
                  reviewCount: { $sum: 1 },
                },
              },
            ]),
            startTime > new Date()
              ? getProviderBusyBookings(providerIds)
              : [],
          ])
        : [[], [], []];
    const availabilityByProvider = new Map(
      availabilityRecords.map((record) => [record.provider.toString(), record])
    );
    const ratingByProvider = new Map(
      ratingResults.map((rating) => [rating._id.toString(), rating])
    );
    const bookingsByProvider = new Map();
    for (const booking of conflictingBookings) {
      const providerId = booking.provider.toString();
      const providerBookings = bookingsByProvider.get(providerId) || [];
      providerBookings.push(booking);
      bookingsByProvider.set(providerId, providerBookings);
    }
    const requestTimePassed =
      !Number.isFinite(startTime.getTime()) || startTime <= new Date();

    const quotationResults = quotations.map((quotation) => {
      const provider = quotation.provider;
      const providerId = provider?._id?.toString();
      let availabilityCheck;

      if (!provider || provider.isActive !== true ||
          !providerMatchesRequest(provider, serviceRequest)) {
        availabilityCheck = {
          available: false,
          message: "This professional is no longer eligible for hiring.",
        };
      } else {
        const endTime = new Date(
          startTime.getTime() +
            quotation.estimatedDurationMinutes * 60 * 1000
        );
        const scheduleCheck = checkProviderAvailability(
          availabilityByProvider.get(providerId),
          startTime,
          endTime
        );

        if (requestTimePassed) {
          availabilityCheck = {
            ...scheduleCheck,
            available: false,
            message: "The requested service time has already passed.",
          };
        } else if (
          scheduleCheck.available && (!reachable(availabilityByProvider.get(providerId), provider, serviceRequest) ||
            conflicts(availabilityByProvider.get(providerId), bookingsByProvider.get(providerId) || [], startTime, endTime))
        ) {
          availabilityCheck = {
            ...scheduleCheck,
            available: false,
            message: "Provider is offline or unavailable for this time.",
          };
        } else {
          availabilityCheck = scheduleCheck;
        }
      }

      return {
        ...quotation.toObject(),
        availability: availabilityCheck,
        providerRating: ratingByProvider.get(providerId) || {
          averageRating: 0,
          reviewCount: 0,
        },
      };
    });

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
      status: {
        $in: [
          "pending",
          "counter_declined",
          "terms_updated",
          "accepted",
          "closed",
          "cancelled",
        ],
      },
    })
      .populate({
        path: "request",
        select:
          "requestId title category description address area customArea preferredStart estimatedDurationMinutes budget status progressStatus statusHistory customer booking",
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

import mongoose from "mongoose";
import Quotation from "../models/Quotation.js";
import ServiceRequest from "../models/ServiceRequest.js";
import User from "../models/User.js";
import { emitToUsers } from "../realtime.js";
import {
  createNotifications,
  emitProviderNotifications,
} from "../utils/providerNotifications.js";
import {
  canSubmitQuotationRevision,
  getLatestQuotationOffer,
  normalizeDeclineReason,
} from "../utils/quotationOffers.js";

export const declineQuotation = async (req, res) => {
  const { quotationId } = req.params;
  const rawReason = req.body?.reason;
  const reason = normalizeDeclineReason(rawReason);

  if (!mongoose.Types.ObjectId.isValid(quotationId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid quotation ID.",
    });
  }
  if (!reason) {
    return res.status(400).json({
      success: false,
      message:
        typeof rawReason === "string" && rawReason.trim().length > 500
          ? "Decline reason cannot exceed 500 characters."
          : "A decline reason is required.",
    });
  }

  const session = await mongoose.startSession();
  let declinedQuotation;
  let serviceRequest;
  let notifications = [];
  let providerId;

  try {
    await session.withTransaction(async () => {
      const quotation = await Quotation.findById(quotationId).session(session);
      if (!quotation) {
        const error = new Error("Quotation not found.");
        error.statusCode = 404;
        throw error;
      }
      providerId = quotation.provider;

      serviceRequest = await ServiceRequest.findOne({
        _id: quotation.request,
        customer: req.user._id,
        status: "active",
        preferredStart: { $gt: new Date() },
      }).session(session);
      if (!serviceRequest) {
        const error = new Error(
          "This service request is no longer open for offer responses."
        );
        error.statusCode = 409;
        throw error;
      }

      const latestOffer = getLatestQuotationOffer(quotation);
      if (
        quotation.status !== "pending" ||
        !latestOffer ||
        latestOffer.proposedBy.toString() !== quotation.provider.toString()
      ) {
        const error = new Error(
          "Only an open provider offer can be declined."
        );
        error.statusCode = 409;
        throw error;
      }

      const requestLock = await ServiceRequest.updateOne(
        {
          _id: serviceRequest._id,
          customer: req.user._id,
          status: "active",
          preferredStart: { $gt: new Date() },
        },
        { $inc: { quotationRevisionVersion: 1 } },
        { session }
      );
      if (requestLock.modifiedCount !== 1) {
        const error = new Error(
          "This service request is no longer open for offer responses."
        );
        error.statusCode = 409;
        throw error;
      }

      const declinedAt = new Date();
      declinedQuotation = await Quotation.findOneAndUpdate(
        {
          _id: quotation._id,
          request: serviceRequest._id,
          status: "pending",
          price: quotation.price,
        },
        {
          $set: {
            status: "counter_declined",
            declineReason: reason,
            declinedAt,
            declinedPrice: quotation.price,
          },
          $push: {
            declineHistory: {
              reason,
              price: quotation.price,
              declinedAt,
            },
          },
        },
        { returnDocument: "after", runValidators: true, session }
      );
      if (!declinedQuotation) {
        const error = new Error(
          "This offer has already been updated. Refresh and try again."
        );
        error.statusCode = 409;
        throw error;
      }

      const provider = await User.findById(quotation.provider)
        .select("name")
        .session(session);
      const providerName = provider?.name || "the provider";
      const requestName = serviceRequest.title || serviceRequest.category;
      const canRevise = canSubmitQuotationRevision(
        { ...quotation.toObject(), status: "counter_declined" },
        serviceRequest
      );
      const providerPath =
        `/provider/quotations?requestId=${serviceRequest._id}&quotationId=${quotation._id}&revise=1`;
      const customerPath =
        `/customer/requests/${serviceRequest._id}/quotations`;

      notifications = await createNotifications({
        entries: [
          {
            recipientId: quotation.provider,
            quotationId: quotation._id,
            targetPath: providerPath,
            title: "Counter-offer declined",
            message:
              `The customer declined your counter-offer for '${requestName}'. ` +
              `Reason: ${reason}. ` +
              (canRevise
                ? "You can submit a revised offer."
                : "No further revised offers are available for this request."),
          },
          {
            recipientId: serviceRequest.customer,
            quotationId: quotation._id,
            targetPath: customerPath,
            title: "Counter-offer declined",
            message:
              `You declined ${providerName}'s counter-offer. Reason: ${reason}. ` +
              (canRevise
                ? "The provider may submit a revised offer."
                : "The provider cannot submit another revised offer."),
          },
        ],
        type: "quotation-declined",
        title: "Counter-offer declined",
        message: "A counter-offer was declined.",
        requestId: serviceRequest._id,
        session,
        emit: false,
      });

      declinedQuotation = await Quotation.findById(quotation._id)
        .populate("provider", "name")
        .session(session);
    });

    emitProviderNotifications(notifications);
    emitToUsers(
      [serviceRequest.customer, providerId],
      "quotation:updated",
      {
        requestId: serviceRequest._id.toString(),
        quotationId: declinedQuotation._id.toString(),
        action: "declined",
      }
    );

    return res.status(200).json({
      success: true,
      message: "Counter-offer declined.",
      quotation: declinedQuotation,
    });
  } catch (error) {
    console.error("Decline quotation error:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Failed to decline the offer.",
    });
  } finally {
    await session.endSession();
  }
};

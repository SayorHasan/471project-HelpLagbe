import { providerMatchesRequest } from "../utils/directRequests.js";
import { conflicts, reachable } from "../utils/jobFit.js";
import { getProviderBusyBookings } from "../utils/providerAvailability.js";
import { createBookingAlerts, publishAlerts, verificationBlock } from "../services/bookingJourney.js";

import mongoose from "mongoose";

import { JobCode, checkCode } from "../utils/jobCode.js";
import Booking from "../models/Booking.js";
import Quotation from "../models/Quotation.js";
import ServiceRequest from "../models/ServiceRequest.js";
import Availability from "../models/Availability.js";
import User from "../models/User.js";
import Review from "../models/Review.js";
import CustomerReview from "../models/CustomerReview.js";
import { removeUploadedFiles } from "../middleware/uploadMiddleware.js";
import { canProviderAccessRequest } from "../utils/directRequests.js";
import { emitRequestToProviders } from "../utils/requestRealtime.js";
import { buildPaymentUpdate, paymentDueAction } from "../utils/paymentNotifications.js";

import checkProviderAvailability, {
  NO_SCHEDULE_MESSAGE,
} from "../utils/checkProviderAvailability.js";
import {
  canRespondToQuotation,
  getLatestQuotationOffer,
} from "../utils/quotationOffers.js";
import {
  canRequestEarlyStart,
  hasReachedScheduledStart,
  resolveEarlyStartRequest,
} from "../utils/earlyStart.js";
import {
  buildCancellationNotification,
  canCancelBooking,
  getCancellationReasonError,
} from "../utils/bookingCancellation.js";
import { createAdministrativeNotifications } from "../utils/administrativeNotifications.js";
import {
  emitToUsers,
} from "../realtime.js";
import {
  getProviderAcceptanceEmailAlert,
  getProviderProgressEmailAlert,
  sendEmailToUsersSafely,
} from "../utils/emailNotifications.js";

const formatEmailBookingTime = (startTime) =>
  new Date(startTime).toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    dateStyle: "medium",
    timeStyle: "short",
  });

const createInitialHistory = (serviceRequest, quotation, booking) => {
  const requestedAt =
    serviceRequest?.createdAt || booking.createdAt || new Date();
  const quotationAt =
    quotation?.createdAt || booking.createdAt || requestedAt;

  return [
    {
      status: "requested",
      changedAt: requestedAt,
      changedBy: serviceRequest?.customer || booking.customer,
    },
    {
      status: "quotation-received",
      changedAt: quotationAt,
      changedBy: quotation?.provider || booking.provider,
    },
    {
      status: "booked",
      changedAt: booking.createdAt || quotationAt,
      changedBy: serviceRequest?.customer || booking.customer,
    },
  ];
};

const getBookingHistory = (booking) => {
  if (booking.statusHistory?.length) return booking.statusHistory;

  const history = createInitialHistory(
    booking.request,
    booking.quotation,
    booking
  );
  if (booking.status === "in-progress") {
    history.push({
      status: "in-progress",
      changedAt: booking.updatedAt || booking.createdAt,
      changedBy: booking.provider,
    });
  } else if (booking.status === "completed" || booking.status === "cancelled") {
    history.push({
      status: booking.status,
      changedAt:
        (booking.status === "cancelled" && booking.cancelledAt) ||
        booking.updatedAt ||
        booking.createdAt,
      changedBy:
        (booking.status === "cancelled" && booking.cancelledBy) ||
        booking.provider,
    });
  }
  return history;
};

const applyBookingProgress = async ({
  booking,
  serviceRequest,
  status,
  changedBy,
  session,
  cancellationReason,
}) => {
  const quotation = await Quotation.findById(booking.quotation).session(session);
  if (!booking.statusHistory.length) {
    booking.statusHistory = serviceRequest?.statusHistory?.length
      ? serviceRequest.statusHistory
      : createInitialHistory(serviceRequest, quotation, booking);
  }

  const changedAt = new Date();
  booking.verificationRequestedAt = null;
  if (status === "completed" && booking.warrantyDays > 0) {
    booking.warrantyUntil = new Date(changedAt.getTime() + booking.warrantyDays * 86400000);
  }
  booking.status = status;
  booking.progressStatus = status;
  booking.statusHistory.push({ status, changedAt, changedBy });

  if (
    ["in-progress", "cancelled"].includes(status) &&
    booking.earlyStartRequest?.status === "pending"
  ) {
    booking.earlyStartRequest.status = "expired";
    booking.earlyStartRequest.respondedAt = changedAt;
    booking.earlyStartRequest.respondedBy = changedBy;
  }

  if (status === "cancelled") {
    booking.cancellationReason = cancellationReason.trim();
    booking.cancelledBy = changedBy;
    booking.cancelledAt = changedAt;
  }

  await booking.save({ session });

  if (serviceRequest) {
    serviceRequest.progressStatus = status;
    serviceRequest.statusHistory = booking.statusHistory;
    if (status === "cancelled") {
      serviceRequest.status = "cancelled";
      serviceRequest.cancellationReason = booking.cancellationReason;
      serviceRequest.cancelledBy = changedBy;
      serviceRequest.cancelledAt = changedAt;
    }
    await serviceRequest.save({ session });
  }

  await Quotation.updateMany(
    { request: booking.request },
    {
      $set: {
        progressStatus: status,
        statusHistory: booking.statusHistory,
      },
    },
    { session }
  );
};

// Customer accepts a quotation and creates a booking
export const acceptQuotation = async (req, res) => {
  let confirmationAlerts = [];
  const session = await mongoose.startSession();

  try {
    const { quotationId } = req.params;
    const { requestId } = req.body;

    if (!mongoose.Types.ObjectId.isValid(quotationId) ||
        !mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quotation or request ID.",
      });
    }

    let booking;
    let targetProvider = null;
    let quotationProviderIds = [];

    await session.withTransaction(async () => {
      const serviceRequest = await ServiceRequest.findById(requestId).session(
        session
      );

      if (
        !serviceRequest ||
        (req.user.role === "customer" &&
          serviceRequest.customer.toString() !== req.user._id.toString())
      ) {
        const error = new Error("Service request not found.");
        error.statusCode = 404;
        throw error;
      }

      if (serviceRequest.status !== "active") {
        const error = new Error("This service request is no longer open.");
        error.statusCode = 409;
        throw error;
      }

      // Find the selected quotation
      const quotation = await Quotation.findOne({
        _id: quotationId,
        request: requestId,
      }).session(session);

      if (!quotation) {
        const error = new Error("Quotation not found.");
        error.statusCode = 404;
        throw error;
      }

      if (!canProviderAccessRequest(serviceRequest, quotation.provider)) {
        const error = new Error("This quotation does not belong to the selected professional.");
        error.statusCode = 403;
        throw error;
      }
      targetProvider = serviceRequest.targetProvider;

      const requestQuotations = await Quotation.find({
        request: serviceRequest._id,
      })
        .select("provider")
        .session(session)
        .lean();
      quotationProviderIds = requestQuotations.map(
        (requestQuotation) => requestQuotation.provider
      );

      const isCustomer =
        req.user.role === "customer" &&
        serviceRequest.customer.toString() === req.user._id.toString();
      const isProvider =
        req.user.role === "provider" &&
        quotation.provider.toString() === req.user._id.toString();
      if (!isCustomer && !isProvider) {
        const error = new Error(
          "You are not authorized to accept this quotation."
        );
        error.statusCode = 403;
        throw error;
      }

      if (quotation.status !== "pending") {
        const error = new Error("This quotation is no longer available.");
        error.statusCode = 409;
        throw error;
      }

      if (
        !canRespondToQuotation({
          quotation,
          serviceRequest,
          user: req.user,
        })
      ) {
        const error = new Error(
          "You cannot accept your own latest offer. Wait for the other participant to respond."
        );
        error.statusCode = 409;
        throw error;
      }

      const latestOffer = getLatestQuotationOffer(quotation);
      if (!latestOffer) {
        const error = new Error("This quotation has no valid offer.");
        error.statusCode = 409;
        throw error;
      }

      // Verify that the provider is still active and approved
      const provider = await User.findById(
        quotation.provider
      ).session(session);

      if (
        !provider ||
        !provider.isActive ||
        provider.role !== "provider" ||
        !providerMatchesRequest(provider, serviceRequest)
      ) {
        const error = new Error(
          "This provider is no longer eligible for hiring."
        );
        error.statusCode = 400;
        throw error;
      }

      // Calculate the booking period
      const startTime = new Date(serviceRequest.preferredStart);

      const endTime = new Date(
        startTime.getTime() +
        quotation.estimatedDurationMinutes * 60 * 1000
      );

      if (startTime <= new Date()) {
        const error = new Error(
          "The requested service time has already passed."
        );
        error.statusCode = 400;
        throw error;
      }

      // Retrieve provider availability
      const availability = await Availability.findOne({
        provider: quotation.provider,
      }).session(session);

      // Lock the provider's availability document.
      // Concurrent booking transactions for this provider
      // will conflict and be retried by MongoDB.
      if (!availability) {
        const error = new Error(NO_SCHEDULE_MESSAGE);
        error.statusCode = 409;
        throw error;
      }

      const lockResult = await Availability.updateOne(
        { _id: availability._id },
        { $inc: { bookingVersion: 1 } },
        { session }
      );

      if (lockResult.matchedCount !== 1) {
        const error = new Error(
          "Could not verify provider availability."
        );
        error.statusCode = 409;
        throw error;
      }

      // Check working days, hours, holidays and unavailable periods
      const availabilityCheck = checkProviderAvailability(
        availability,
        startTime,
        endTime
      );

      if (!reachable(availability, provider, serviceRequest)) throw Object.assign(new Error("Provider is offline or outside their travel radius."), { statusCode: 409 });
      if (!availabilityCheck.available) {
        const error = new Error(availabilityCheck.message);
        error.statusCode = 409;
        throw error;
      }

      // Check existing bookings for time conflicts
      const conflictingBooking = conflicts(availability,
        await getProviderBusyBookings([quotation.provider], session), startTime, endTime);

      if (conflictingBooking) {
        const error = new Error(
          "Provider already has a booking during this time."
        );
        error.statusCode = 409;
        throw error;
      }

      const bookedAt = new Date();
      const bookedEvent = {
        status: "booked",
        changedAt: bookedAt,
        changedBy: req.user._id,
      };
      const previousHistory = serviceRequest.statusHistory?.length
        ? serviceRequest.statusHistory
        : quotation.statusHistory?.length
          ? quotation.statusHistory
          : createInitialHistory(serviceRequest, quotation, {
              createdAt: bookedAt,
            }).slice(0, 2);
      const statusHistory = [...previousHistory, bookedEvent];

      // Create the booking
      const createdBookings = await Booking.create(
        [
          {
            request: serviceRequest._id,
            quotation: quotation._id,
            customer: serviceRequest.customer,
            provider: quotation.provider,
            startTime,
            endTime,
            warrantyDays: quotation.warrantyDays || 0,
            agreedPrice: latestOffer.price,
            jobTitle: serviceRequest.title || serviceRequest.category,
            jobCategory: serviceRequest.category,
            jobDescription: serviceRequest.description,
            serviceAddress: serviceRequest.address,
            serviceArea: serviceRequest.area || "",
            progressStatus: "booked",
            statusHistory,
          },
        ],
        { session }
      );

      booking = createdBookings[0];
      confirmationAlerts = await createBookingAlerts(booking, "Booking confirmed", session);

      // Mark the selected quotation as accepted
      const quotationUpdate = await Quotation.updateOne(
        {
          _id: quotation._id,
          status: "pending",
        },
        {
          $set: {
            status: "accepted",
            progressStatus: "booked",
            statusHistory,
          },
        },
        { session }
      );

      if (quotationUpdate.modifiedCount !== 1) {
        const error = new Error(
          "Could not accept the selected quotation."
        );
        error.statusCode = 409;
        throw error;
      }

      // Close all competing pending quotations
      await Quotation.updateMany(
        {
          request: serviceRequest._id,
          _id: { $ne: quotation._id },
          status: "pending",
        },
        {
          $set: {
            status: "closed",
            progressStatus: "booked",
            statusHistory,
          },
        },
        { session }
      );

      // Mark the service request as hired
      const requestUpdate = await ServiceRequest.updateOne(
        {
          _id: serviceRequest._id,
          status: "active",
        },
        {
          $set: {
            status: "hired",
            progressStatus: "booked",
            statusHistory,
            hiredQuotation: quotation._id,
            booking: booking._id,
          },
        },
        { session }
      );

      if (requestUpdate.modifiedCount !== 1) {
        const error = new Error(
          "Could not update the service request."
        );
        error.statusCode = 409;
        throw error;
      }
    });

    publishAlerts(confirmationAlerts);
    emitToUsers(
      [booking.customer, booking.provider],
      "booking:created",
      {
        bookingId: booking._id.toString(),
        requestId: booking.request.toString(),
        status: booking.status,
      }
    );
    emitToUsers(
      [booking.customer, ...quotationProviderIds],
      "quotation:updated",
      {
        requestId: booking.request.toString(),
        quotationId: booking.quotation.toString(),
      }
    );
    emitRequestToProviders(targetProvider, {
      requestId: booking.request.toString(),
      status: "hired",
    });

    const bookingTime = formatEmailBookingTime(booking.startTime);
    if (req.user.role === "provider") {
      const acceptanceEmailAlert = getProviderAcceptanceEmailAlert({
        booking,
        bookingTime,
      });
      await sendEmailToUsersSafely(acceptanceEmailAlert);
    }

    return res.status(201).json({
      success: true,
      message: "Quotation accepted and booking confirmed successfully.",
      booking,
    });
  } catch (error) {
    console.error("Accept quotation error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This service request already has a booking.",
      });
    }

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Failed to accept quotation.",
    });
  } finally {
    await session.endSession();
  }
};

// Get all bookings belonging to the logged-in customer
export const getCustomerBookings = async (req, res) => {
  try {
    const bookings = await Booking.find({
      customer: req.user._id,
    })
      .populate("provider", "name email phone")
      .populate(
        "request",
        "title category description address preferredStart estimatedDurationMinutes referenceImages progressStatus statusHistory createdAt"
      )
      .populate("quotation", "price estimatedDurationMinutes proposal")
      .populate("cancelledBy", "name role")
      .sort({ startTime: 1 });

    return res.status(200).json({
      success: true,
      count: bookings.length,
      bookings,
    });
  } catch (error) {
    console.error("Get customer bookings error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve customer bookings.",
    });
  }
};

// Get all bookings assigned to the logged-in provider
export const getProviderBookings = async (req, res) => {
  try {
    const bookings = await Booking.find({
      provider: req.user._id,
    })
      .select("+payout")
      .populate("customer", "name email phone")
      .populate(
        "request",
        "title category description address preferredStart estimatedDurationMinutes referenceImages progressStatus statusHistory"
      )
      .populate("quotation", "price estimatedDurationMinutes proposal")
      .populate("cancelledBy", "name role")
      .sort({ startTime: 1 });

    // A provider may have several similar jobs. Only expose readiness, never code material.
    const activeIds = bookings.filter(job => ["confirmed", "in-progress"].includes(job.status))
      .map(job => job._id);
    const records = activeIds.length ? await JobCode.find({
      _id: { $in: activeIds }, attempts: { $lt: 5 }, expiresAt: { $gt: new Date() },
    }).select("_id stage expiresAt").lean() : [];
    const ready = new Map(records.map(row => [String(row._id), row]));
    const serverTime = Date.now();
    return res.status(200).json({
      success: true,
      count: bookings.length,
      serverTime,
      bookings: bookings.map(job => {
        const code = ready.get(job.id);
        const stage = job.status === "confirmed" ? "in-progress" : "completed";
        return { ...job.toObject(), codeExpiresAt: code?.stage === stage ? code.expiresAt : null };
      }),
    });
  } catch (error) {
    console.error("Get provider bookings error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve provider bookings.",
    });
  }
};

// Get one booking. Only its customer, its provider or an admin can view it.
export const getBookingById = async (req, res) => {
  try {
    const { bookingId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID.",
      });
    }

    const booking = await Booking.findById(bookingId)
      .populate("customer", "name email phone")
      .populate("provider", "name email phone")
      .populate(
        "request",
        "requestId title category description address area preferredStart estimatedDurationMinutes referenceImages progressStatus statusHistory createdAt"
      )
      .populate("quotation", "price estimatedDurationMinutes proposal createdAt provider")
      .populate("cancelledBy", "name role");

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    const userId = req.user._id.toString();
    const isCustomer = booking.customer._id.toString() === userId;
    const isProvider = booking.provider._id.toString() === userId;
    const isAdmin = req.user.role === "admin";

    if (!isCustomer && !isProvider && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to view this booking.",
      });
    }

    const [reviewOfProvider, reviewOfCustomer] = await Promise.all([
      Review.findOne({ booking: booking._id }).select("rating comment createdAt"),
      CustomerReview.findOne({ booking: booking._id }).select("rating comment createdAt"),
    ]);

    // "review" is the current user's submitted review; receivedReview is feedback from the other participant.
    const review = isProvider ? reviewOfCustomer : reviewOfProvider;
    const receivedReview = isProvider ? reviewOfProvider : isCustomer ? reviewOfCustomer : null;

    return res.status(200).json({
      success: true,
      booking: {
        ...booking.toObject(),
        statusHistory: getBookingHistory(booking),
        review,
        receivedReview,
      },
    });
  } catch (error) {
    console.error("Get booking error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve booking.",
    });
  }
};

export const getCustomerPendingEarlyStartRequests = async (req, res) => {
  try {
    const bookings = await Booking.find({
      customer: req.user._id,
      status: "confirmed",
      "earlyStartRequest.status": "pending",
      startTime: { $gt: new Date() },
    })
      .populate("provider", "name")
      .populate("request", "title")
      .sort({ "earlyStartRequest.requestedAt": 1 });

    return res.status(200).json({ success: true, bookings });
  } catch (error) {
    console.error("Get pending early-start requests error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve early-start requests.",
    });
  }
};

export const requestEarlyStart = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const { bookingId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID.",
      });
    }

    let updatedBooking;
    await session.withTransaction(async () => {
      const booking = await Booking.findById(bookingId).session(session);
      if (!booking) {
        const error = new Error("Booking not found.");
        error.statusCode = 404;
        throw error;
      }

      if (booking.provider.toString() !== req.user._id.toString()) {
        const error = new Error("Only the assigned provider can request an early start.");
        error.statusCode = 403;
        throw error;
      }

      if (!canRequestEarlyStart({
        booking,
        providerId: req.user._id,
      })) {
        const error = new Error(
          "An early start cannot be requested for this booking."
        );
        error.statusCode = 409;
        throw error;
      }

      booking.earlyStartRequest = {
        status: "pending",
        requestedAt: new Date(),
        respondedAt: null,
        respondedBy: null,
      };
      await booking.save({ session });
      updatedBooking = booking;
    });

    const payload = {
      bookingId: updatedBooking._id.toString(),
      requestId: updatedBooking.request.toString(),
      status: updatedBooking.status,
    };
    emitToUsers(
      [updatedBooking.customer],
      "booking:early-start-requested",
      payload
    );
    emitToUsers(
      [updatedBooking.customer, updatedBooking.provider],
      "booking:updated",
      payload
    );

    return res.status(200).json({
      success: true,
      message: "Early-start approval requested.",
      booking: updatedBooking,
    });
  } catch (error) {
    if (!error.statusCode) {
      console.error("Request early start error:", error);
    }
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Failed to request an early start.",
    });
  } finally {
    await session.endSession();
  }
};

export const respondToEarlyStartRequest = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const { bookingId } = req.params;
    const decision = req.body?.decision;

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID.",
      });
    }
    if (!["approve", "decline"].includes(decision)) {
      return res.status(400).json({
        success: false,
        message: "Choose whether to approve or decline the early start.",
      });
    }

    let updatedBooking;
    let resolvedDecision;
    await session.withTransaction(async () => {
      const booking = await Booking.findById(bookingId).session(session);
      if (!booking) {
        const error = new Error("Booking not found.");
        error.statusCode = 404;
        throw error;
      }

      if (booking.customer.toString() !== req.user._id.toString()) {
        const error = new Error("Only the customer can decide this request.");
        error.statusCode = 403;
        throw error;
      }
      if (
        booking.status !== "confirmed" ||
        booking.earlyStartRequest?.status !== "pending"
      ) {
        const error = new Error("This early-start request is no longer pending.");
        error.statusCode = 409;
        throw error;
      }

      const respondedAt = new Date();
      resolvedDecision = resolveEarlyStartRequest({
        booking,
        decision,
        respondedBy: req.user._id,
        now: respondedAt,
      });
      if (resolvedDecision === "expired") {
        await booking.save({ session });
        updatedBooking = booking;
        return;
      }

      // Approval permits early verification. Only the verified status update starts work.
      await booking.save({ session });
      updatedBooking = booking;
    });

    const payload = {
      bookingId: updatedBooking._id.toString(),
      requestId: updatedBooking.request.toString(),
      status: updatedBooking.status,
      decision: resolvedDecision,
    };
    emitToUsers(
      [updatedBooking.customer, updatedBooking.provider],
      "booking:early-start-resolved",
      payload
    );
    emitToUsers(
      [updatedBooking.customer, updatedBooking.provider],
      "booking:updated",
      payload
    );

    return res.status(200).json({
      success: true,
      message:
        resolvedDecision === "approved"
          ? "Early start approved."
          : resolvedDecision === "declined"
            ? "Early start declined. The provider can start at the scheduled time."
            : "The scheduled start time has arrived; the provider can start now.",
      decision: resolvedDecision,
      booking: updatedBooking,
    });
  } catch (error) {
    if (!error.statusCode) {
      console.error("Respond to early-start request error:", error);
    }
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Failed to respond to the early-start request.",
    });
  } finally {
    await session.endSession();
  }
};

// Update booking status
export const updateBookingStatus = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const { bookingId } = req.params;
    const { status, cancellationReason } = req.body;

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID.",
      });
    }

    if (!["in-progress", "completed", "cancelled"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking status.",
      });
    }

    const cancellationReasonError =
      status === "cancelled"
        ? getCancellationReasonError(cancellationReason)
        : null;
    if (cancellationReasonError) {
      return res.status(400).json({
        success: false,
        message: cancellationReasonError,
      });
    }

    let updatedBooking;
    let verificationError;
    let earlyStartExpired = false;
    await session.withTransaction(async () => {
      const booking = await Booking.findById(bookingId).session(session);
      if (!booking) {
        const error = new Error("Booking not found.");
        error.statusCode = 404;
        throw error;
      }

      const isCustomer =
        req.user.role === "customer" &&
        booking.customer.toString() === req.user._id.toString();
      const isProvider =
        req.user.role === "provider" &&
        booking.provider.toString() === req.user._id.toString();

      if (!isCustomer && !isProvider) {
        const error = new Error(
          "You are not authorized to update this booking."
        );
        error.statusCode = 403;
        throw error;
      }

      if (isCustomer && status !== "cancelled") {
        const error = new Error("Customers can only cancel bookings.");
        error.statusCode = 403;
        throw error;
      }

      if (["completed", "cancelled"].includes(booking.status)) {
        const error = new Error("Completed or cancelled jobs cannot be changed.");
        error.statusCode = 400;
        throw error;
      }

      if (status === "in-progress") {
        if (!isProvider || booking.status !== "confirmed") {
          const error = new Error(
            "Only the assigned provider can start a booked job."
          );
          error.statusCode = 400;
          throw error;
        }
        if (!hasReachedScheduledStart(booking.startTime) && booking.earlyStartRequest?.status !== "approved") {
          const error = new Error(
            "The customer must approve an early start before the scheduled time."
          );
          error.statusCode = 400;
          throw error;
        }
      } else if (status === "completed") {
        if (!isProvider || booking.status !== "in-progress") {
          const error = new Error(
            "Only the assigned provider can complete an in-progress job."
          );
          error.statusCode = 400;
          throw error;
        }
      } else if (!canCancelBooking(booking.status)) {
        const error = new Error(
          "Bookings can only be cancelled before they are completed."
        );
        error.statusCode = 400;
        throw error;
      }

      const serviceRequest = await ServiceRequest.findById(
        booking.request
      ).session(session);
      verificationError = null;
      if (status !== "cancelled") {
        verificationError = verificationBlock(booking);
        if (verificationError) return;
        const record = await JobCode.findById(bookingId).session(session);
        verificationError = checkCode(record, booking._id, status, req.body.otp);
        if (verificationError) {
          // Commit failed attempts before returning the verification error.
          if (record?.isModified("attempts")) await record.save({ session });
          return;
        }
      }
      await JobCode.deleteOne({ _id: bookingId }, { session });
      if (booking.reschedule?.status === "pending") booking.reschedule.status = "expired";
      earlyStartExpired =
        booking.earlyStartRequest?.status === "pending" &&
        ["in-progress", "cancelled"].includes(status);
      await applyBookingProgress({
        booking,
        serviceRequest,
        status,
        changedBy: req.user._id,
        session,
        cancellationReason,
      });

      updatedBooking = booking;
    });

    if (verificationError) return res.status(400).json({ success: false, message: verificationError });

    if (earlyStartExpired) {
      emitToUsers(
        [updatedBooking.customer, updatedBooking.provider],
        "booking:early-start-resolved",
        {
          bookingId: updatedBooking._id.toString(),
          requestId: updatedBooking.request.toString(),
          status: updatedBooking.status,
          decision: "expired",
        }
      );
    }

    const paymentAction = paymentDueAction(updatedBooking);
    emitToUsers(
      [updatedBooking.customer, updatedBooking.provider],
      "booking:updated",
      {
        bookingId: updatedBooking._id.toString(),
        requestId: updatedBooking.request.toString(),
        status: updatedBooking.status,
        ...(paymentAction ? buildPaymentUpdate(updatedBooking, paymentAction) : {}),
      }
    );

    // Tell the other person about the cancellation. The booking is already
    // cancelled at this point, so a notification problem must not fail the request.
    if (status === "cancelled") {
      try {
        await createAdministrativeNotifications([
          buildCancellationNotification({
            booking: updatedBooking,
            cancelledByRole: req.user.role,
            cancelledByName: req.user.name,
          }),
        ]);
      } catch (notificationError) {
        console.error("Booking cancellation notification failed:", notificationError);
      }
    }

    if (req.user.role === "provider") {
      const progressEmailAlert = getProviderProgressEmailAlert({
        booking: updatedBooking,
        status,
      });
      if (progressEmailAlert) {
        await sendEmailToUsersSafely(progressEmailAlert);
      }
    }

    return res.status(200).json({
      success: true,
      message: `Booking status updated to ${status}.`,
      booking: updatedBooking,
    });
  } catch (error) {
    if (!error.statusCode) {
      console.error("Update booking status error:", error);
    }

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Failed to update booking status.",
    });
  } finally {
    await session.endSession();
  }
};

export const uploadBookingEvidence = async (req, res) => {
  const uploadedFiles = Object.values(req.files || {}).flat();
  let keepUploadedFiles = false;

  try {
    const { bookingId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID.",
      });
    }

    const beforeFiles = req.files?.beforeImages || [];
    const afterFiles = req.files?.afterImages || [];
    if (!beforeFiles.length && !afterFiles.length) {
      return res.status(400).json({
        success: false,
        message: "Choose at least one before or after image.",
      });
    }

    let booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    if (
      req.user.role !== "provider" ||
      booking.provider.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        success: false,
        message: "Only the assigned provider can upload work evidence.",
      });
    }

    if (booking.workSubmittedAt || ["completed", "cancelled"].includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: "Evidence cannot be changed after submission or closure.",
      });
    }

    if (
      booking.beforeImages.length + beforeFiles.length > 5 ||
      booking.afterImages.length + afterFiles.length > 5
    ) {
      return res.status(400).json({
        success: false,
        message: "A maximum of 5 before and 5 after images is allowed.",
      });
    }

    if (afterFiles.length && booking.status !== "in-progress") {
      return res.status(400).json({
        success: false,
        message: "After photos can only be uploaded while work is in progress.",
      });
    }

    const paths = files => files.map(file => "/uploads/evidence/" + file.filename);
    booking = await Booking.findOneAndUpdate({
      _id: booking._id, provider: req.user._id, status: booking.status, workSubmittedAt: null,
      beforeImages: { $size: booking.beforeImages.length },
      afterImages: { $size: booking.afterImages.length },
    }, { $push: {
      beforeImages: { $each: paths(beforeFiles) },
      afterImages: { $each: paths(afterFiles) },
    } }, { returnDocument: "after" });
    if (!booking) return res.status(409).json({ message: "Booking changed. Please check the photos and try again." });
    keepUploadedFiles = true;
    emitToUsers([booking.customer, booking.provider], "booking:updated", { bookingId: booking.id, status: booking.status });

    return res.status(200).json({
      success: true,
      message: "Work evidence uploaded successfully.",
      booking,
    });
  } catch (error) {
    console.error("Upload booking evidence error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to upload work evidence.",
    });
  } finally {
    if (!keepUploadedFiles) await removeUploadedFiles(uploadedFiles);
  }
};

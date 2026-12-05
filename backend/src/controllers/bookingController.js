
import mongoose from "mongoose";

import Booking from "../models/Booking.js";
import Quotation from "../models/Quotation.js";
import ServiceRequest from "../models/ServiceRequest.js";
import Availability from "../models/Availability.js";
import User from "../models/User.js";
import Review from "../models/Review.js";

import checkProviderAvailability from "../utils/checkProviderAvailability.js";

// Customer accepts a quotation and creates a booking
export const acceptQuotation = async (req, res) => {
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

    await session.withTransaction(async () => {
      // Find the customer's service request
      const serviceRequest = await ServiceRequest.findOne({
        _id: requestId,
        customer: req.user._id,
      }).session(session);

      if (!serviceRequest) {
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

      if (quotation.status !== "pending") {
        const error = new Error("This quotation is no longer available.");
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
        provider.providerVerification !== "approved"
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
        const error = new Error(
          "Provider availability schedule was not found."
        );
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

      if (!availabilityCheck.available) {
        const error = new Error(availabilityCheck.message);
        error.statusCode = 409;
        throw error;
      }

      // Check existing bookings for time conflicts
      const conflictingBooking = await Booking.findOne({
        provider: quotation.provider,
        status: { $in: ["confirmed", "in-progress"] },
        startTime: { $lt: endTime },
        endTime: { $gt: startTime },
      }).session(session);

      if (conflictingBooking) {
        const error = new Error(
          "Provider already has a booking during this time."
        );
        error.statusCode = 409;
        throw error;
      }

      // Create the booking
      const createdBookings = await Booking.create(
        [
          {
            request: serviceRequest._id,
            quotation: quotation._id,
            customer: req.user._id,
            provider: quotation.provider,
            startTime,
            endTime,
            agreedPrice: quotation.price,
            jobTitle: serviceRequest.title || serviceRequest.category,
            jobCategory: serviceRequest.category,
            jobDescription: serviceRequest.description,
            serviceAddress: serviceRequest.address,
            serviceArea: serviceRequest.area || "",
          },
        ],
        { session }
      );

      booking = createdBookings[0];

      // Mark the selected quotation as accepted
      const quotationUpdate = await Quotation.updateOne(
        {
          _id: quotation._id,
          status: "pending",
        },
        {
          $set: { status: "accepted" },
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
          $set: { status: "closed" },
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
        "title category description address preferredStart estimatedDurationMinutes"
      )
      .populate("quotation", "price estimatedDurationMinutes proposal")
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
      .populate("customer", "name email phone")
      .populate(
        "request",
        "title category description address preferredStart estimatedDurationMinutes"
      )
      .populate("quotation", "price estimatedDurationMinutes proposal")
      .sort({ startTime: 1 });

    return res.status(200).json({
      success: true,
      count: bookings.length,
      bookings,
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
        "requestId title category description address area preferredStart estimatedDurationMinutes"
      )
      .populate("quotation", "price estimatedDurationMinutes proposal")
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

    const review = await Review.findOne({
      booking: booking._id,
    }).select("rating comment createdAt");

    return res.status(200).json({
      success: true,
      booking: {
        ...booking.toObject(),
        review,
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

// Update booking status
export const updateBookingStatus = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const { status, cancellationReason } = req.body;

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID.",
      });
    }

    const booking = await Booking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    const isCustomer =
      req.user.role === "customer" &&
      booking.customer.toString() === req.user._id.toString();

    const isProvider =
      req.user.role === "provider" &&
      booking.provider.toString() === req.user._id.toString();

    if (!isCustomer && !isProvider) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to update this booking.",
      });
    }

    // Customer can only cancel a confirmed booking.
    if (isCustomer) {
      if (status !== "cancelled") {
        return res.status(403).json({
          success: false,
          message: "Customers can only cancel bookings.",
        });
      }
    }

    // Validate allowed status transitions.
    if (status === "in-progress") {
  if (!isProvider || booking.status !== "confirmed") {
    return res.status(400).json({
      success: false,
      message: "Only the assigned provider can start a confirmed booking.",
    });
  }

  if (new Date() < booking.startTime) {
    return res.status(400).json({
      success: false,
      message: "You cannot start this booking before its scheduled time.",
    });
  }
    } else if (status === "completed") {
      if (!isProvider || booking.status !== "in-progress") {
        return res.status(400).json({
          success: false,
          message: "Only the assigned provider can complete an in-progress booking.",
        });
      }
    } else if (status === "cancelled") {
      if (booking.status !== "confirmed") {
        return res.status(400).json({
          success: false,
          message: "Only confirmed bookings can be cancelled.",
        });
      }

      if (
        typeof cancellationReason !== "string" ||
        !cancellationReason.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "A cancellation reason is required.",
        });
      }

      if (cancellationReason.trim().length > 500) {
        return res.status(400).json({
          success: false,
          message: "Cancellation reason cannot exceed 500 characters.",
        });
      }

      booking.cancellationReason = cancellationReason.trim();
      booking.cancelledBy = req.user._id;
      booking.cancelledAt = new Date();
    } else {
      return res.status(400).json({
        success: false,
        message: "Invalid booking status.",
      });
    }

    booking.status = status;
    await booking.save();

    return res.status(200).json({
      success: true,
      message: `Booking status updated to ${status}.`,
      booking,
    });
  } catch (error) {
    console.error("Update booking status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update booking status.",
    });
  }
};

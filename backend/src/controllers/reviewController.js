import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import CustomerReview from "../models/CustomerReview.js";
import { analyzeAndCacheReview } from "../utils/getReviewSentiments.js";

export const createReview = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const { rating, comment = "" } = req.body || {};
    const role = req.user.role;

    // The authenticated user determines the direction, never the request body.
    if (!["customer", "provider"].includes(role)) {
      return res.status(403).json({
        success: false,
        message: "Only booking participants can submit reviews.",
      });
    }
    const ReviewModel = role === "provider" ? CustomerReview : Review;

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID.",
      });
    }

    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      return res.status(400).json({
        success: false,
        message: "Rating must be a whole number from 1 to 5.",
      });
    }

    if (typeof comment !== "string" || comment.trim().length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Review comment is invalid.",
      });
    }

    const booking = await Booking.findOne({
      _id: bookingId,
      [role]: req.user._id,
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    if (booking.status !== "completed") {
      return res.status(409).json({
        success: false,
        message: "You can review a booking only after it is completed.",
      });
    }

    const existingReview = await ReviewModel.findOne({ booking: booking._id });

    if (existingReview) {
      return res.status(409).json({
        success: false,
        message: "You have already reviewed this booking.",
      });
    }

    const review = await ReviewModel.create({
      booking: booking._id,
      customer: booking.customer,
      provider: booking.provider,
      rating,
      comment: comment.trim(),
    });

    if (ReviewModel === Review) {
      void analyzeAndCacheReview(review);
    }

    return res.status(201).json({
      success: true,
      message: "Review submitted successfully.",
      review,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "You have already reviewed this booking.",
      });
    }

    console.error("Create review error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to submit review.",
    });
  }
};

export const getMyReviews = async (req, res) => {
  try {
    const reviews = await Review.find({ provider: req.user._id })
      .populate("customer", "name")
      .populate("booking", "jobTitle")
      .sort({ createdAt: -1 });

    const averageResult = await Review.aggregate([
      { $match: { provider: req.user._id } },
      {
        $group: {
          _id: null,
          averageRating: { $avg: "$rating" },
          reviewCount: { $sum: 1 },
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      averageRating: averageResult[0]?.averageRating || 0,
      reviewCount: reviews.length,
      reviews,
    });
  } catch (error) {
    console.error("Get reviews error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve reviews.",
    });
  }
};


export const getCustomerReviews = async (req, res) => {
  try {
    const reviews = await CustomerReview.find({ customer: req.user._id })
      .populate("provider", "name")
      .sort({ createdAt: -1 });

    const averageRating = reviews.length
      ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
      : 0;

    return res.status(200).json({
      success: true,
      averageRating,
      reviewCount: reviews.length,
      reviews,
    });
  } catch (error) {
    console.error("Get customer reviews error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve customer reviews.",
    });
  }
};

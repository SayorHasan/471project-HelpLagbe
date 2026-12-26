import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import getReviewSentiments from "../utils/getReviewSentiments.js";

const ONGOING_STATUSES = ["confirmed", "in-progress"];

export const getMyHistory = async (req, res) => {
  try {
    const filter =
      req.user.role === "provider"
        ? { provider: req.user._id }
        : { customer: req.user._id };

    if (req.query?.view === "complaint") {
      const bookings = await Booking.find(filter)
        .select("jobTitle jobCategory request provider customer status startTime agreedPrice updatedAt createdAt")
        .populate(req.user.role === "provider" ? "customer" : "provider", "name")
        .populate("request", "title category")
        .sort({ updatedAt: -1, createdAt: -1, _id: -1 })
        .lean();
      return res.status(200).json({ success: true, bookings });
    }

    const bookings = await Booking.find(filter)
      .populate("customer", "name phone profileImage")
      .populate("provider", "name phone profileImage")
      .populate("request", "title category address")
      .sort({ startTime: -1 })
      .lean();

    const bookingIds = bookings.map((booking) => booking._id);
    const reviews = await Review.find({ booking: { $in: bookingIds } })
      .select("booking provider rating comment createdAt")
      .lean();

    const sentimentByReview = await getReviewSentiments(reviews);

    const reviewByBooking = {};
    reviews.forEach((review) => {
      const sentiment = sentimentByReview[review._id.toString()];
      review.sentiment = sentiment ? sentiment.label : null;
      reviewByBooking[review.booking.toString()] = review;
    });

    const history = {
      ongoing: [],
      completed: [],
      cancelled: [],
    };

    bookings.forEach((booking) => {
      booking.review = reviewByBooking[booking._id.toString()] || null;

      if (ONGOING_STATUSES.includes(booking.status)) {
        history.ongoing.push(booking);
      } else if (booking.status === "completed") {
        history.completed.push(booking);
      } else if (booking.status === "cancelled") {
        history.cancelled.push(booking);
      }
    });

    return res.status(200).json({
      success: true,
      role: req.user.role,
      counts: {
        ongoing: history.ongoing.length,
        completed: history.completed.length,
        cancelled: history.cancelled.length,
        total: bookings.length,
      },
      history,
    });
  } catch (error) {
    console.error("Get service history error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve service history.",
    });
  }
};

import mongoose from "mongoose";

// A provider's review of the customer after a completed booking.
// Separate from Review to preserve existing reviews, indexes and sentiment analysis.
const customerReviewSchema = new mongoose.Schema(
  {
    booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    provider: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 1000, default: "" },
  },
  { timestamps: true }
);

customerReviewSchema.index({ booking: 1 }, { unique: true });
customerReviewSchema.index({ customer: 1, createdAt: -1 });

export default mongoose.model("CustomerReview", customerReviewSchema);

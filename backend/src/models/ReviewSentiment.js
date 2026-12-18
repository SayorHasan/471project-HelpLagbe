import mongoose from "mongoose";

const reviewSentimentSchema = new mongoose.Schema(
  {
    review: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Review",
      required: true,
    },
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    label: {
      type: String,
      enum: ["positive", "neutral", "negative"],
      required: true,
    },
    score: {
      type: Number,
      min: 0,
      max: 1,
      default: null,
    },
    source: {
      type: String,
      enum: ["huggingface", "rating"],
      required: true,
    },
  },
  { timestamps: true }
);

reviewSentimentSchema.index({ review: 1 }, { unique: true });
reviewSentimentSchema.index({ provider: 1 });

const ReviewSentiment = mongoose.model("ReviewSentiment", reviewSentimentSchema);

export default ReviewSentiment;

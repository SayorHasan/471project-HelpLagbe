import Review from "../models/Review.js";
import getReviewSentiments from "../utils/getReviewSentiments.js";

export const getMySentimentSummary = async (req, res) => {
  try {
    const reviews = await Review.find({ provider: req.user._id })
      .populate("customer", "name")
      .populate("booking", "jobTitle jobCategory")
      .sort({ createdAt: -1 })
      .lean();

    const sentimentByReview = await getReviewSentiments(reviews);

    const summary = {
      positive: 0,
      neutral: 0,
      negative: 0,
      notAnalyzed: 0,
    };

    reviews.forEach((review) => {
      const sentiment = sentimentByReview[review._id.toString()];
      review.sentiment = sentiment
        ? { label: sentiment.label, score: sentiment.score, source: sentiment.source }
        : null;

      if (sentiment) {
        summary[sentiment.label] += 1;
      } else {
        summary.notAnalyzed += 1;
      }
    });

    return res.status(200).json({
      success: true,
      totalReviews: reviews.length,
      summary,
      reviews,
    });
  } catch (error) {
    console.error("Get sentiment summary error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load review sentiment.",
    });
  }
};

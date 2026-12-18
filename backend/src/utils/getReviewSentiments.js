import ReviewSentiment from "../models/ReviewSentiment.js";
import analyzeSentiment from "./analyzeSentiment.js";

const getReviewSentiments = async (reviews) => {
  const reviewIds = reviews.map((review) => review._id);

  const savedSentiments = await ReviewSentiment.find({
    review: { $in: reviewIds },
  }).lean();

  const sentimentByReview = {};
  savedSentiments.forEach((sentiment) => {
    sentimentByReview[sentiment.review.toString()] = sentiment;
  });

  for (const review of reviews) {
    const reviewId = review._id.toString();

    if (sentimentByReview[reviewId]) continue;

    try {
      const result = await analyzeSentiment(review.comment, review.rating);

      const sentiment = await ReviewSentiment.create({
        review: review._id,
        provider: review.provider._id || review.provider,
        label: result.label,
        score: result.score,
        source: result.source,
      });

      sentimentByReview[reviewId] = sentiment.toObject();
    } catch (error) {
      console.error("Sentiment analysis failed:", error.message);
    }
  }

  return sentimentByReview;
};

export default getReviewSentiments;

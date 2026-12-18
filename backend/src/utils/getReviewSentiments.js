import ReviewSentiment from "../models/ReviewSentiment.js";
import analyzeSentiment from "./analyzeSentiment.js";

const getReviewSentiments = async (reviews) => {
  if (!reviews.length) return {};

  const reviewIds = reviews.map((review) => review._id);

  const savedSentiments = await ReviewSentiment.find({
    review: { $in: reviewIds },
  }).lean();

  const sentimentByReview = {};
  savedSentiments.forEach((sentiment) => {
    sentimentByReview[sentiment.review.toString()] = sentiment;
  });

  return sentimentByReview;
};

export const analyzeAndCacheReview = async (review) => {
  try {
    const result = await analyzeSentiment(review.comment, review.rating);
    const providerId = review.provider?._id || review.provider;

    await ReviewSentiment.findOneAndUpdate(
      { review: review._id },
      {
        $set: {
          provider: providerId,
          label: result.label,
          score: result.score,
          source: result.source,
        },
      },
      {
        upsert: true,
        returnDocument: "after",
        setDefaultsOnInsert: true,
      }
    );
  } catch (error) {
    console.error("Sentiment analysis failed:", error?.message || error);
  }
};

export default getReviewSentiments;

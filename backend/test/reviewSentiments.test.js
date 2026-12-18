import assert from "node:assert/strict";
import test from "node:test";
import Booking from "../src/models/Booking.js";
import Review from "../src/models/Review.js";
import ReviewSentiment from "../src/models/ReviewSentiment.js";
import { createReview } from "../src/controllers/reviewController.js";
import analyzeSentiment from "../src/utils/analyzeSentiment.js";
import getReviewSentiments, {
  analyzeAndCacheReview,
} from "../src/utils/getReviewSentiments.js";

test("review sentiment reads return cached records without invoking the API", async () => {
  const originalFind = ReviewSentiment.find;
  const originalFetch = globalThis.fetch;
  const cached = { review: "review-1", label: "positive", source: "huggingface" };
  let query;

  ReviewSentiment.find = (filter) => {
    query = filter;
    return { lean: async () => [cached] };
  };
  globalThis.fetch = async () => {
    throw new Error("The API should not be called by a read.");
  };

  try {
    const result = await getReviewSentiments([{ _id: "review-1" }]);
    assert.deepEqual(query, { review: { $in: ["review-1"] } });
    assert.equal(result["review-1"], cached);
  } finally {
    ReviewSentiment.find = originalFind;
    globalThis.fetch = originalFetch;
  }
});

test("new reviews are analyzed externally and their result is cached", async () => {
  const originalFetch = globalThis.fetch;
  const originalFindOneAndUpdate = ReviewSentiment.findOneAndUpdate;
  const previousSpaceUrl = process.env.HF_SPACE_URL;
  const saved = [];
  const signals = [];

  process.env.HF_SPACE_URL = "https://sentiment.example/";
  globalThis.fetch = async (url, options = {}) => {
    signals.push(options.signal);
    if (url.endsWith("/call/analyze")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ event_id: "event-1" }),
      };
    }

    return {
      ok: true,
      status: 200,
      text: async () => 'data: [{"label":"positive","score":0.93}]',
    };
  };
  ReviewSentiment.findOneAndUpdate = async (...args) => saved.push(args);

  try {
    await analyzeAndCacheReview({
      _id: "review-2",
      provider: { _id: "provider-1" },
      rating: 1,
      comment: "Helpful and professional",
    });

    assert.equal(signals.length, 2);
    assert.ok(signals.every((signal) => signal instanceof AbortSignal));
    assert.equal(saved.length, 1);
    assert.deepEqual(saved[0][0], { review: "review-2" });
    assert.deepEqual(saved[0][1].$set, {
      provider: "provider-1",
      label: "positive",
      score: 0.93,
      source: "huggingface",
    });
  } finally {
    globalThis.fetch = originalFetch;
    ReviewSentiment.findOneAndUpdate = originalFindOneAndUpdate;
    if (previousSpaceUrl === undefined) delete process.env.HF_SPACE_URL;
    else process.env.HF_SPACE_URL = previousSpaceUrl;
  }
});

test("external sentiment failures safely fall back to the star rating", async () => {
  const originalFetch = globalThis.fetch;
  const previousSpaceUrl = process.env.HF_SPACE_URL;

  process.env.HF_SPACE_URL = "https://sentiment.example";
  globalThis.fetch = async () => {
    throw new Error("service unavailable");
  };

  try {
    assert.deepEqual(await analyzeSentiment("A good experience", 5), {
      label: "positive",
      score: null,
      source: "rating",
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (previousSpaceUrl === undefined) delete process.env.HF_SPACE_URL;
    else process.env.HF_SPACE_URL = previousSpaceUrl;
  }
});

test("external sentiment requests abort after the configured timeout", async () => {
  const originalFetch = globalThis.fetch;
  const previousSpaceUrl = process.env.HF_SPACE_URL;
  let wasAborted = false;

  process.env.HF_SPACE_URL = "https://sentiment.example";
  globalThis.fetch = async (_url, { signal }) =>
    new Promise((resolve, reject) => {
      signal.addEventListener(
        "abort",
        () => {
          wasAborted = true;
          reject(new Error("request aborted"));
        },
        { once: true }
      );
    });

  try {
    assert.deepEqual(await analyzeSentiment("A good experience", 4), {
      label: "positive",
      score: null,
      source: "rating",
    });
    assert.equal(wasAborted, true);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousSpaceUrl === undefined) delete process.env.HF_SPACE_URL;
    else process.env.HF_SPACE_URL = previousSpaceUrl;
  }
});

test("review creation responds without waiting for sentiment persistence", async () => {
  const originalBookingFindOne = Booking.findOne;
  const originalReviewFindOne = Review.findOne;
  const originalReviewCreate = Review.create;
  const originalFindOneAndUpdate = ReviewSentiment.findOneAndUpdate;
  const booking = {
    _id: "booking-1",
    customer: "customer-1",
    provider: "provider-1",
    status: "completed",
  };
  let sentimentPersisted = false;
  let status;

  Booking.findOne = async () => booking;
  Review.findOne = async () => null;
  Review.create = async (data) => ({ _id: "review-3", ...data });
  ReviewSentiment.findOneAndUpdate = async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
    sentimentPersisted = true;
  };

  try {
    await createReview(
      {
        params: { bookingId: "507f1f77bcf86cd799439011" },
        body: { rating: 5, comment: "" },
        user: { role: "customer", _id: "customer-1" },
      },
      {
        status(value) {
          status = value;
          return this;
        },
        json() {
          return this;
        },
      }
    );

    assert.equal(status, 201);
    assert.equal(sentimentPersisted, false);
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(sentimentPersisted, true);
  } finally {
    Booking.findOne = originalBookingFindOne;
    Review.findOne = originalReviewFindOne;
    Review.create = originalReviewCreate;
    ReviewSentiment.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

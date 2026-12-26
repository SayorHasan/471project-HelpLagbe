import { T } from "../../Language";
import { useEffect, useState } from "react";
import { Frown, Meh, MessageSquareText, Smile, Sparkles, Star } from "lucide-react";

import { getMySentimentSummary } from "../../services/sentimentService";
import "./reviewInsights.css";

const sentimentInfo = {
  positive: { label: "Positive", icon: Smile },
  neutral: { label: "Neutral", icon: Meh },
  negative: { label: "Negative", icon: Frown },
};

const formatDate = (date) =>
  new Date(date).toLocaleDateString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

function ReviewInsights() {
  const [data, setData] = useState({
    totalReviews: 0,
    summary: { positive: 0, neutral: 0, negative: 0, notAnalyzed: 0 },
    reviews: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadInsights = async () => {
      try {
        const result = await getMySentimentSummary();
        setData(result);
      } catch (err) {
        setError(err.response?.data?.message || "Could not load review insights.");
      } finally {
        setLoading(false);
      }
    };

    loadInsights();
  }, []);

  const { summary, totalReviews, reviews } = data;

  const percent = (count) =>
    totalReviews === 0 ? 0 : Math.round((count / totalReviews) * 100);

  return (
    <div className="ri-page">
      <section className="ri-hero">
        <div>
          <span className="ri-eyebrow">
            <Sparkles size={14} />
            AI powered by Hugging Face
          </span>
          <h1><T>Review Insights</T></h1>
          <p>
            Every review you receive is read by an AI model and labelled as
            positive, neutral or negative.
          </p>
        </div>
        <div className="ri-total">
          <strong>{totalReviews}</strong>
          <span>Reviews</span>
        </div>
      </section>

      {loading && <div className="ri-empty">Loading review insights...</div>}

      {!loading && error && <div className="ri-empty ri-error">{error}</div>}

      {!loading && !error && (
        <>
          <section className="ri-summary">
            {Object.entries(sentimentInfo).map(([key, info]) => {
              const Icon = info.icon;

              return (
                <div key={key} className={`ri-summary-card ri-${key}`}>
                  <div className="ri-summary-icon">
                    <Icon size={24} />
                  </div>
                  <div>
                    <p>{info.label}</p>
                    <h3>{summary[key]}</h3>
                  </div>
                  <span className="ri-percent">{percent(summary[key])}%</span>
                </div>
              );
            })}
          </section>

          {totalReviews > 0 && (
            <div className="ri-bar">
              {Object.keys(sentimentInfo).map((key) =>
                summary[key] > 0 ? (
                  <div
                    key={key}
                    className={`ri-bar-part ri-bar-${key}`}
                    style={{ width: `${percent(summary[key])}%` }}
                  />
                ) : null
              )}
            </div>
          )}

          {summary.notAnalyzed > 0 && (
            <p className="ri-warning">
              Sentiment analysis is pending for {summary.notAnalyzed} review(s).
              Ratings are still included.
            </p>
          )}

          {reviews.length === 0 ? (
            <div className="ri-empty">
              <MessageSquareText size={34} />
              <p>No reviews yet. They will appear here after completed jobs.</p>
            </div>
          ) : (
            <div className="ri-list">
              {reviews.map((review) => {
                const label = review.sentiment?.label;
                const info = label ? sentimentInfo[label] : null;
                const Icon = info?.icon;

                return (
                  <article key={review._id} className="ri-card">
                    <div className="ri-card-top">
                      <div>
                        <h3>{review.customer?.name || "Customer"}</h3>
                        <small>
                          {review.booking?.jobTitle || "Service"} ·{" "}
                          {formatDate(review.createdAt)}
                        </small>
                      </div>
                      {info ? (
                        <span className={`ri-badge ri-badge-${label}`}>
                          <Icon size={14} />
                          {info.label}
                        </span>
                      ) : (
                        <span className="ri-badge">Not analysed</span>
                      )}
                    </div>

                    <div className="ri-stars">
                      {[1, 2, 3, 4, 5].map((number) => (
                        <Star
                          key={number}
                          size={16}
                          fill={number <= review.rating ? "#f59e0b" : "none"}
                          color="#f59e0b"
                        />
                      ))}
                    </div>

                    <p className="ri-comment">
                      {review.comment ? `"${review.comment}"` : "No written comment."}
                    </p>

                    {review.sentiment && (
                      <small className="ri-source">
                        {review.sentiment.source === "huggingface"
                          ? `AI confidence: ${Math.round(review.sentiment.score * 100)}%`
                          : "No text, so the label is based on the star rating"}
                      </small>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default ReviewInsights;

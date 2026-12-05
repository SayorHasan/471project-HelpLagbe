import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { ArrowLeft, Star } from "lucide-react";
 
import { getBookingById } from "../../services/bookingService";
import { submitBookingReview } from "../../services/reviewService";
import { useAuth } from "../../context/AuthContext";
import "./bookingDetails.css";
 
const statusLabels = {
  confirmed: "Confirmed",
  "in-progress": "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};
 
const formatDateTime = (date) => {
  if (!date) return "Not set";
 
  return new Date(date).toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};
 
const formatPrice = (price) => `৳${Number(price).toLocaleString("en-BD")}`;
 
function BookingDetails() {
  const { bookingId } = useParams();
  const { user } = useAuth();
 
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewSuccess, setReviewSuccess] = useState("");
 
  const backLink =
    user?.role === "provider" ? "/provider/bookings" : "/customer/bookings";
 
  useEffect(() => {
    getBookingById(bookingId)
      .then((data) => setBooking(data.booking))
      .catch((error) => {
        setError(
          error.response?.data?.message || "Unable to load this booking."
        );
      })
      .finally(() => setLoading(false));
  }, [bookingId]);

  const handleReviewSubmit = async (event) => {
    event.preventDefault();

    try {
      setReviewLoading(true);
      setReviewError("");
      setReviewSuccess("");

      const response = await submitBookingReview(bookingId, {
        rating,
        comment: reviewComment,
      });

      setBooking((currentBooking) => ({
        ...currentBooking,
        review: response.review,
      }));
      setReviewSuccess("Thank you. Your review has been submitted.");
      setReviewComment("");
    } catch (submitError) {
      setReviewError(
        submitError.response?.data?.message ||
          "Unable to submit this review."
      );
    } finally {
      setReviewLoading(false);
    }
  };
 
  if (loading) {
    return <p className="bd-message">Loading booking...</p>;
  }
 
  if (error) {
    return (
      <div className="bd-page">
        <p className="bd-message bd-error">{error}</p>
        <Link to={backLink} className="bd-back">
          <ArrowLeft size={15} /> Back to bookings
        </Link>
      </div>
    );
  }
 
  const request = booking.request || {};
  const quotation = booking.quotation || {};
 
  const jobTitle = booking.jobTitle || request.title || request.category;
  const jobCategory = booking.jobCategory || request.category;
  const jobDescription = booking.jobDescription || request.description;
  const serviceAddress = booking.serviceAddress || request.address;
  const serviceArea = booking.serviceArea || request.area;
 
  return (
    <div className="bd-page">
      <Link to={backLink} className="bd-back">
        <ArrowLeft size={15} /> Back to bookings
      </Link>
 
      <div className="bd-header">
        <div>
          <span className="bd-category">{jobCategory}</span>
          <h1>{jobTitle}</h1>
          <small>Booking ID: {booking._id}</small>
        </div>
 
        <div className="bd-header-actions">
          <span className={`bd-status bd-status-${booking.status}`}>
            {statusLabels[booking.status] || booking.status}
          </span>
          {["confirmed", "in-progress"].includes(booking.status) && (
            <Link to={`/workspace/${booking._id}`} className="bd-workspace-button">
              <MessageCircle size={15} /> Open Workspace
            </Link>
          )}
        </div>
      </div>
 
      <section className="bd-section">
        <h2>Job Description</h2>
        <p>{jobDescription || "No description provided."}</p>
      </section>
 
      <section className="bd-section bd-grid">
        <div>
          <span>Agreed Price</span>
          <strong>{formatPrice(booking.agreedPrice)}</strong>
        </div>
        <div>
          <span>Start</span>
          <strong>{formatDateTime(booking.startTime)}</strong>
        </div>
        <div>
          <span>End</span>
          <strong>{formatDateTime(booking.endTime)}</strong>
        </div>
        <div>
          <span>Address</span>
          <strong>
            {serviceAddress || "Not provided"}
            {serviceArea ? `, ${serviceArea}` : ""}
          </strong>
        </div>
      </section>
 
      <section className="bd-section bd-grid">
        <div>
          <span>Customer</span>
          <strong>{booking.customer?.name}</strong>
          <p>{booking.customer?.phone || "No phone"}</p>
          <p>{booking.customer?.email}</p>
        </div>
        <div>
          <span>Professional</span>
          <strong>{booking.provider?.name}</strong>
          <p>{booking.provider?.phone || "No phone"}</p>
          <p>{booking.provider?.email}</p>
        </div>
      </section>
 
      {quotation.proposal && (
        <section className="bd-section">
          <h2>Professional's Quotation Notes</h2>
          <p>{quotation.proposal}</p>
        </section>
      )}

      {booking.review && (
        <section className="bd-section bd-review">
          <h2>Your review</h2>
          <p className="bd-review-existing-rating">
            {Array.from({ length: booking.review.rating }, (_, index) => (
              <Star key={index} size={16} fill="currentColor" />
            ))}
            <span>{booking.review.rating} out of 5</span>
          </p>
          {booking.review.comment && <p>{booking.review.comment}</p>}
        </section>
      )}

      {booking.status === "completed" &&
        user?.role === "customer" &&
        !booking.review && (
          <section className="bd-section bd-review">
            <h2>Rate this professional</h2>
            <p>Share feedback about your completed service.</p>

            <form onSubmit={handleReviewSubmit}>
              <div className="bd-rating-options" aria-label="Choose a rating">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    type="button"
                    key={value}
                    className={value <= rating ? "bd-star-active" : ""}
                    onClick={() => setRating(value)}
                    aria-label={`${value} star${value === 1 ? "" : "s"}`}
                  >
                    <Star size={22} fill="currentColor" />
                  </button>
                ))}
              </div>

              <textarea
                value={reviewComment}
                onChange={(event) => setReviewComment(event.target.value)}
                maxLength={1000}
                placeholder="Write a short review (optional)"
              />

              {reviewError && (
                <p className="bd-review-error">{reviewError}</p>
              )}
              {reviewSuccess && (
                <p className="bd-review-success">{reviewSuccess}</p>
              )}

              <button
                type="submit"
                className="bd-review-submit"
                disabled={reviewLoading}
              >
                {reviewLoading ? "Submitting..." : "Submit Review"}
              </button>
            </form>
          </section>
        )}
 
      {booking.status === "cancelled" && (
        <section className="bd-section bd-cancelled">
          <h2>Cancellation</h2>
          <p>Reason: {booking.cancellationReason || "Not provided"}</p>
          <p>
            Cancelled by: {booking.cancelledBy?.name || "Unknown"} on{" "}
            {formatDateTime(booking.cancelledAt)}
          </p>
        </section>
      )}
    </div>
  );
}
 
export default BookingDetails;
 
import Visit from "./Visit";
import FinanceActions from "./FinanceActions";
import { T } from "../../Language";
import { CustomerCode, VerifyDialog } from "./Verification";
import { BookingTools } from "./BookingTools";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  LoaderCircle,
  MessageCircle,
  Play,
  Star,
  Upload,
  XCircle,
} from "lucide-react";
 
import {
  getBookingById,
  requestVerification,
  requestEarlyStart,
  updateBookingStatus,
  uploadBookingEvidence,
} from "../../services/bookingService";
import { submitBookingReview } from "../../services/reviewService";
import { useAuth } from "../../context/useAuth";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import JobProgressTracker from "../../components/common/JobProgressTracker";
import CancellationDialog from "../../components/common/CancellationDialog";
import { getImageLink } from "../../services/profileService";
import { downloadBookingCalendar } from "../../utils/calendar";
import Workspace from "./Workspace";
import PaymentCard from "./PaymentCard";
import "./bookingDetails.css";
 
const statusLabels = {
  confirmed: "Booked",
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
  const socket = useRealtimeSocket();
 
  const [booking, setBooking] = useState(null);
  const updatePayment = useCallback((payment) => {
    setBooking((current) => current ? { ...current, ...payment } : current);
  }, []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewSuccess, setReviewSuccess] = useState("");
  const [target, setTarget] = useState(null);
  const [progressError, setProgressError] = useState("");
  const [progressLoading, setProgressLoading] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [evidenceError, setEvidenceError] = useState("");
  const [evidenceLoading, setEvidenceLoading] = useState("");
  const [evidenceFiles, setEvidenceFiles] = useState({
    beforeImages: [],
    afterImages: [],
  });
  const fetchVersion = useRef(0);
  const evidencePreviews = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(evidenceFiles).map(([category, files]) => [
          category,
          files.map((file) => ({
            file,
            url: URL.createObjectURL(file),
          })),
        ])
      ),
    [evidenceFiles]
  );

  useEffect(
    () => () => {
      Object.values(evidencePreviews)
        .flat()
        .forEach(({ url }) => URL.revokeObjectURL(url));
    },
    [evidencePreviews]
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
 
  const backLink =
    user?.role === "provider" ? "/provider/bookings" : "/customer/bookings";
 
  const fetchBooking = useCallback(async () => {
    const version = ++fetchVersion.current;
    try {
      const data = await getBookingById(bookingId);
      if (version === fetchVersion.current) {
        setBooking(data.booking);
        setError("");
      }
    } catch (error) {
      if (version === fetchVersion.current) {
        setError(
          error.response?.data?.message || "Unable to load this booking."
        );
      }
    } finally {
      if (version === fetchVersion.current) setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    let active = true;
    const version = ++fetchVersion.current;
    getBookingById(bookingId)
      .then((data) => {
        if (active && version === fetchVersion.current) {
          setBooking(data.booking);
          setError("");
        }
      })
      .catch((error) => {
        if (active && version === fetchVersion.current) {
          setError(
            error.response?.data?.message || "Unable to load this booking."
          );
        }
      })
      .finally(() => {
        if (active && version === fetchVersion.current) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [bookingId]);

  useEffect(() => {
    if (!socket) return undefined;

    const refresh = () => fetchBooking();
    const refreshThisBooking = (event) => {
      if (event.bookingId === bookingId) refresh();
    };

    socket.on("connect", refresh);
    socket.on("booking:updated", refreshThisBooking);

    return () => {
      socket.off("connect", refresh);
      socket.off("booking:updated", refreshThisBooking);
    };
  }, [bookingId, fetchBooking, socket]);

  const handleProgressUpdate = async (status, cancellationReason, otp) => {
    if (!otp && status === "completed" && !window.confirm("Mark this job as completed?")) {
      return;
    }

    if (status !== "cancelled" && !otp) {
      setProgressError("");
      setTarget({ status, bookingId, customer: booking.customer?.name });
      requestVerification(bookingId, status).catch(() => setProgressError("Ask the customer to open Booking Details manually."));
      return;
    }
    try {
      setProgressLoading(true);
      setProgressError("");
      const response = await updateBookingStatus(bookingId, {
        status,
        otp,
        ...(cancellationReason ? { cancellationReason } : {}),
      });
      setBooking((current) => ({
        ...current,
        status: response.booking.status,
        progressStatus: response.booking.progressStatus,
        statusHistory: response.booking.statusHistory,
        cancellationReason: response.booking.cancellationReason,
        cancelledBy:
          status === "cancelled"
            ? { name: user?.name || "You", role: user?.role }
            : response.booking.cancelledBy,
        cancelledAt: response.booking.cancelledAt,
        earlyStartRequest: response.booking.earlyStartRequest,
      }));
      if (status === "cancelled") setShowCancelDialog(false);
    } catch (updateError) {
      if (status === "cancelled") throw updateError;
      throw new Error(updateError.response?.data?.message || "Unable to update job progress.", { cause: updateError });
    } finally {
      setProgressLoading(false);
    }
  };

  const handleEarlyStartRequest = async () => {
    try {
      setProgressLoading(true);
      setProgressError("");
      const response = await requestEarlyStart(bookingId);
      setBooking((current) => ({
        ...current,
        earlyStartRequest: response.booking.earlyStartRequest,
      }));
    } catch (requestError) {
      setProgressError(
        requestError.response?.data?.message ||
          "Unable to request an early start."
      );
    } finally {
      setProgressLoading(false);
    }
  };

  const handleEvidenceSelection = (category, event) => {
    const files = Array.from(event.currentTarget.files || []);
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    const existingCount = booking?.[category]?.length || 0;
    const invalidFile = files.find(
      (file) =>
        !allowedTypes.includes(file.type) ||
        file.size === 0 ||
        file.size > 5 * 1024 * 1024
    );

    setEvidenceError("");
    if (invalidFile) {
      setEvidenceError("Choose JPEG, PNG, or WebP images no larger than 5 MB.");
      setEvidenceFiles((current) => ({ ...current, [category]: [] }));
    } else if (existingCount + files.length > 5) {
      setEvidenceError("You can upload up to 5 images in each category.");
      setEvidenceFiles((current) => ({ ...current, [category]: [] }));
    } else {
      setEvidenceFiles((current) => ({ ...current, [category]: files }));
    }
    event.currentTarget.value = "";
  };

  const handleEvidenceUpload = async (category) => {
    try {
      setEvidenceLoading(category);
      setEvidenceError("");
      const response = await uploadBookingEvidence(bookingId, {
        [category]: evidenceFiles[category],
      });
      setBooking((current) => ({
        ...current,
        beforeImages: response.booking.beforeImages,
        afterImages: response.booking.afterImages,
      }));
      setEvidenceFiles((current) => ({ ...current, [category]: [] }));
    } catch (uploadError) {
      setEvidenceError(
        uploadError.response?.data?.message || "Unable to upload work evidence."
      );
    } finally {
      setEvidenceLoading("");
    }
  };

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
          <ArrowLeft size={15} /> <T>Back to bookings</T>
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
  const currentUserId = user?.id || user?._id;
  const isAssignedProvider =
    user?.role === "provider" &&
    booking.provider?._id?.toString() === currentUserId?.toString();
  const isCustomer =
    user?.role === "customer" &&
    booking.customer?._id?.toString() === currentUserId?.toString();
  const isActiveBooking = ["confirmed", "in-progress"].includes(booking.status);
  const beforeScheduledStart =
    now < new Date(booking.startTime).getTime() && booking.earlyStartRequest?.status !== "approved";
  const earlyStartStatus = booking.earlyStartRequest?.status;
  const canRequestEarlyStart =
    beforeScheduledStart && !earlyStartStatus;
  const canSyncCalendar = Boolean(booking.startTime && booking.endTime);
 
  return (
    <div className="bd-page">
      <Link to={backLink} className="bd-back">
        <ArrowLeft size={15} /> <T>Back to bookings</T>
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
              <MessageCircle size={15} /> <T>Open full workspace</T>
            </Link>
          )}
        </div>
      </div>
      <div className="bd-workspace-grid">
        <main className="bd-main-column">
          {target?.bookingId === bookingId && <VerifyDialog target={target} close={() => setTarget(null)}
            submit={otp => handleProgressUpdate(target.status, null, otp)} />}
          {(isCustomer || isAssignedProvider) && <Visit key={booking._id} booking={booking} customer={isCustomer}
            refresh={fetchBooking} early={beforeScheduledStart} now={now} />}
          {isCustomer && ((booking.status === "confirmed" && booking.arrivedAt && !beforeScheduledStart) ||
            (booking.status === "in-progress" && booking.workSubmittedAt)) &&
            <CustomerCode key={[booking._id, booking.status, booking.startTime].join()} booking={booking} />}
          {(isAssignedProvider || isCustomer) && <BookingTools booking={booking} userId={currentUserId} refresh={fetchBooking} />}
          {isCustomer && booking.paymentStatus === "paid" &&
            <FinanceActions key={booking._id} job={booking} role="customer" refresh={fetchBooking} />}
          <section className="bd-section bd-description">
            <h2><T>Job description</T></h2>
            <p>{jobDescription || "No description provided."}</p>
          </section>

          <section className="bd-section bd-progress-section">
            <JobProgressTracker
              status={booking.progressStatus || booking.status}
              history={booking.statusHistory || []}
            />
          </section>

          <div className="bd-service-tools">
            <section className="bd-section bd-calendar-card">
              <div className="bd-card-heading">
                <CalendarDays size={18} />
                <h2><T>Calendar sync</T></h2>
              </div>
              <p>Save the scheduled booking details to your calendar.</p>
              <button
                type="button"
                onClick={() => downloadBookingCalendar(booking)}
                disabled={!canSyncCalendar}
              >
                <CalendarDays size={16} /> <T>Add to calendar</T>
              </button>
            </section>

            <PaymentCard
              key={booking._id}
              booking={booking}
              isCustomer={isCustomer}
              isProvider={isAssignedProvider}
              onPaymentChange={updatePayment}
            />
          </div>

          {request.referenceImages?.length > 0 && (
            <section className="bd-section">
              <h2><T>Customer reference images</T></h2>
              <div className="bd-image-gallery">
                {request.referenceImages.map((image, index) => (
                  <a
                    href={getImageLink(image)}
                    target="_blank"
                    rel="noreferrer"
                    key={`${image}-${index}`}
                  >
                    <img
                      src={getImageLink(image)}
                      alt={`Customer reference ${index + 1}`}
                      loading="lazy"
                    />
                  </a>
                ))}
              </div>
            </section>
          )}

          <section className="bd-section">
            <h2><T>Work evidence</T></h2>
            <div id="review-photos" className="bd-evidence-columns">
              {[
                ["Before", booking.beforeImages || []],
                ["After", booking.afterImages || []],
              ].map(([label, images]) => (
                <div className="bd-evidence-group" key={label}>
                  <h3>{label} <T>photos</T></h3>
                  {images.length ? (
                    <div className="bd-image-gallery">
                      {images.map((image, index) => (
                        <a
                          href={getImageLink(image)}
                          target="_blank"
                          rel="noreferrer"
                          key={`${image}-${index}`}
                        >
                          <img
                            src={getImageLink(image)}
                            alt={`${label} evidence ${index + 1}`}
                            loading="lazy"
                          />
                        </a>
                      ))}
                    </div>
                  ) : (
                    <p>No {label.toLowerCase()} photos uploaded.</p>
                  )}
                </div>
              ))}
            </div>
          </section>

          {(isAssignedProvider || isCustomer) && isActiveBooking && (
            <section className="bd-section bd-job-actions">
              <h2><T>Manage job</T></h2>
              {progressError && (
                <p className="bd-action-error" role="alert">
                  {progressError}
                </p>
              )}
              {isAssignedProvider && booking.arrivedAt && booking.status === "confirmed" && (
                <button
                  type="button"
                  className="bd-job-action-button"
                  onClick={() =>
                    beforeScheduledStart
                      ? handleEarlyStartRequest()
                      : handleProgressUpdate("in-progress")
                  }
                  disabled={
                    progressLoading ||
                    (beforeScheduledStart && !canRequestEarlyStart)
                  }
                >
                  {progressLoading ? (
                    <LoaderCircle size={16} />
                  ) : (
                    <Play size={16} />
                  )}
                  <T>{beforeScheduledStart
                    ? earlyStartStatus === "pending"
                      ? "Waiting for Customer"
                      : canRequestEarlyStart
                        ? "Request Early Start"
                        : "Start at Scheduled Time"
                    : "Start Work"}</T>
                </button>
              )}
              {isAssignedProvider && booking.workSubmittedAt && booking.status === "in-progress" && (
                <button
                  type="button"
                  className="bd-job-action-button"
                  onClick={() => handleProgressUpdate("completed")}
                  disabled={progressLoading}
                >
                  {progressLoading ? (
                    <LoaderCircle size={16} />
                  ) : (
                    <CheckCircle2 size={16} />
                  )}
                  <T>Mark Completed</T>
                </button>
              )}
              {isAssignedProvider && !booking.workSubmittedAt && (
                <div className="bd-upload-controls">
                  <span id="work-evidence" />
                  {["beforeImages", "afterImages"].map((category) => (
                    <div className="bd-upload-control" key={category}>
                      <label htmlFor={`upload-${category}`}>
                        <T>Upload</T>{" "}
                        {category === "beforeImages" ? "before" : "after"} <T>photos</T>
                      </label>
                      <input
                        id={`upload-${category}`}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        onChange={(event) =>
                          handleEvidenceSelection(category, event)
                        }
                        disabled={
                          (booking[category]?.length || 0) >= 5 ||
                          Boolean(evidenceLoading) ||
                          (category === "afterImages" &&
                            booking.status !== "in-progress")
                        }
                      />
                      {evidenceFiles[category].length > 0 && (
                        <>
                          <p>
                            {evidenceFiles[category]
                              .map((file) => file.name)
                              .join(", ")}
                          </p>
                          <div className="bd-image-gallery">
                            {evidencePreviews[category].map(({ file, url }) => (
                              <img
                                key={`${file.name}-${file.lastModified}`}
                                src={url}
                                alt={`Selected ${
                                  category === "beforeImages" ? "before" : "after"
                                } photo`}
                              />
                            ))}
                          </div>
                          <button
                            type="button"
                            className="bd-job-action-button"
                            onClick={() => handleEvidenceUpload(category)}
                            disabled={Boolean(evidenceLoading)}
                          >
                            {evidenceLoading === category ? (
                              <LoaderCircle size={16} />
                            ) : (
                              <Upload size={16} />
                            )}
                            <T>Upload</T>{" "}
                            {category === "beforeImages" ? "Before" : "After"}{" "}
                            <T>Photos</T>
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {evidenceError && (
                <p className="bd-action-error" role="alert">
                  {evidenceError}
                </p>
              )}
              {(isCustomer || isAssignedProvider) && (
                <button
                  type="button"
                  className="bd-cancel-job-button"
                  onClick={() => setShowCancelDialog(true)}
                  disabled={progressLoading}
                >
                  <XCircle size={16} /> <T>Cancel Booking</T>
                </button>
              )}
            </section>
          )}

          {booking.status === "cancelled" && (
            <section className="bd-section bd-cancelled">
              <h2><T>Cancellation</T></h2>
              <p>Reason: {booking.cancellationReason || "Not provided"}</p>
              <p>
                Cancelled by: {booking.cancelledBy?.name || "Unknown"} on{" "}
                {formatDateTime(booking.cancelledAt)}
              </p>
            </section>
          )}
        </main>

        <aside className="bd-sidebar">
          <section className="bd-section bd-booking-summary">
            <h2><T>Booking details</T></h2>
            <div className="bd-summary-item">
              <span>Agreed price</span>
              <strong>{formatPrice(booking.agreedPrice)}</strong>
            </div>
            <div className="bd-summary-item">
              <span>Start</span>
              <strong>{formatDateTime(booking.startTime)}</strong>
            </div>
            <div className="bd-summary-item">
              <span>End</span>
              <strong>{formatDateTime(booking.endTime)}</strong>
            </div>
            <div className="bd-summary-item">
              <span>Service address</span>
              <strong>
                {serviceAddress || "Not provided"}
                {serviceArea ? `, ${serviceArea}` : ""}
              </strong>
            </div>
          </section>

          <section className="bd-section bd-participants">
            <h2><T>People</T></h2>
            <div>
              <span><T>Customer</T></span>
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
              <h2><T>Professional's quotation notes</T></h2>
              <p>{quotation.proposal}</p>
            </section>
          )}

          {isActiveBooking && (
            <section className="bd-section bd-chat-card">
              <div className="bd-card-heading">
                <MessageCircle size={18} />
                <h2><T>Live workspace</T></h2>
              </div>
              <Workspace embedded />
            </section>
          )}

          {(isCustomer || isAssignedProvider) && booking.receivedReview && (
            <section className="bd-section bd-review">
              <h2><T>Review received</T></h2>
              <p className="bd-review-existing-rating">
                <Star size={16} fill="currentColor" />
                <span>{booking.receivedReview.rating} out of 5</span>
              </p>
              {booking.receivedReview.comment && <p>{booking.receivedReview.comment}</p>}
            </section>
          )}

          {(isCustomer || isAssignedProvider) && booking.review && (
            <section className="bd-section bd-review">
              <h2><T>Your review</T></h2>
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
            (isCustomer || isAssignedProvider) &&
            !booking.review && (
              <section className="bd-section bd-review">
                <h2>{isCustomer ? "Rate this professional" : "Rate this customer"}</h2>
                <p>Share feedback about this completed booking.</p>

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
        </aside>
      </div>
      {showCancelDialog && (
        <CancellationDialog
          role={user?.role === "provider" ? "provider" : "customer"}
          subject="booking"
          onClose={() => {
            if (!progressLoading) setShowCancelDialog(false);
          }}
          onConfirm={(reason) => handleProgressUpdate("cancelled", reason)}
        />
      )}
    </div>
  );
}
 
export default BookingDetails;
 
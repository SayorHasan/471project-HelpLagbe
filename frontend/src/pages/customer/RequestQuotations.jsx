import { Matches } from "../Matches";
import { PriceRange } from "../../components/customer/CustomerTools";
import { T } from "../../Language";

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  Banknote,
  CheckCircle2,
  ClipboardList,
  ShieldCheck,
  UserRound,
  Sparkles,
  Award,
  CalendarDays,
  Star,
  BadgeCheck,
} from "lucide-react";

import {
  getRequestQuotations,
  acceptQuotation,
  createCounterOffer,
  declineQuotation,
} from "../../services/quotationService";

import { getMyServiceRequests } from "../../services/serviceRequestService";
import { useAuth } from "../../context/useAuth";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import QuotationNegotiationPanel from "../../components/common/QuotationNegotiationPanel";
import { canUserRespondToQuotation } from "../../utils/quotationOffers";
import { getImageLink } from "../../services/profileService";
import "./request-quotations.css";

function RequestQuotations() {
  const { requestId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const socket = useRealtimeSocket();

  const [quotations, setQuotations] = useState([]);
  const [serviceRequest, setServiceRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState(null);
  const [decliningId, setDecliningId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [liveUpdate, setLiveUpdate] = useState("");
  const [sortBy, setSortBy] = useState("price");
  const liveUpdateTimer = useRef(null);

  const fetchData = useCallback(async (isActive = () => true) => {
    try {
      const [quotationData, requestData] = await Promise.all([
        getRequestQuotations(requestId),
        getMyServiceRequests(),
      ]);

      const currentRequest = (requestData.serviceRequests || []).find(
        (request) => request._id === requestId
      );
      if (!currentRequest) {
        throw new Error("Service request not found.");
      }

      if (!isActive()) return;
      setQuotations(quotationData.quotations || []);
      setServiceRequest(currentRequest);
      setError("");
    } catch (error) {
      if (isActive()) {
        setError(
          error.response?.data?.message ||
            error.message ||
            "Unable to load request information."
        );
      }
    } finally {
      if (isActive()) setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    let active = true;
    const refresh = () => fetchData(() => active);
    const refreshForRequest = (event) => {
      if (event?.requestId !== requestId) return;

      setLiveUpdate("Offers and request status updated automatically.");
      refresh();

      if (liveUpdateTimer.current) {
        clearTimeout(liveUpdateTimer.current);
      }
      liveUpdateTimer.current = setTimeout(() => {
        setLiveUpdate("");
      }, 4000);
    };

    refresh();
    socket?.on("connect", refresh);
    socket?.on("quotation:updated", refreshForRequest);
    socket?.on("request:updated", refreshForRequest);
    socket?.on("booking:created", refreshForRequest);
    socket?.on("booking:updated", refreshForRequest);

    return () => {
      active = false;
      socket?.off("connect", refresh);
      socket?.off("quotation:updated", refreshForRequest);
      socket?.off("request:updated", refreshForRequest);
      socket?.off("booking:created", refreshForRequest);
      socket?.off("booking:updated", refreshForRequest);
      if (liveUpdateTimer.current) {
        clearTimeout(liveUpdateTimer.current);
      }
    };
  }, [fetchData, requestId, socket]);

  const handleCounterOffer = async (quotation, price, message) => {
    await createCounterOffer(quotation._id, price, message);
    await fetchData();
  };

  const handleDecline = async (quotation, reason) => {
    try {
      setDecliningId(quotation._id);
      setError("");
      await declineQuotation(quotation._id, reason);
      await fetchData();
    } finally {
      setDecliningId(null);
    }
  };

  const handleAccept = async (quotation) => {
    const providerName =
      quotation.provider?.name || "this professional";

    const confirmed = window.confirm(
      `Are you sure you want to hire ${providerName} for ${formatPrice(
        quotation.price
      )}? Accepting this offer will create a booking.`
    );

    if (!confirmed) return;

    try {
      setAcceptingId(quotation._id);
      setError("");
      setSuccess("");

      await acceptQuotation(quotation._id, requestId);

      setSuccess("Professional hired successfully!");

      setTimeout(() => {
        navigate("/customer/bookings");
      }, 1200);
    } catch (error) {
      setError(
        error.response?.data?.message ||
          "Unable to accept this quotation. Please try again."
      );
      await fetchData();
      setError(
        error.response?.data?.message ||
          "Unable to accept this quotation. Please try again."
      );
      setAcceptingId(null);
    }
  };

  const formatDuration = (minutes) => {
    if (minutes < 60) {
      return `${minutes} minutes`;
    }

    const hours = minutes / 60;

    if (Number.isInteger(hours)) {
      return `${hours} ${hours === 1 ? "hour" : "hours"}`;
    }

    return `${Math.floor(hours)}h ${minutes % 60}m`;
  };

  const formatPrice = (price) => {
    return `৳${Number(price).toLocaleString("en-BD")}`;
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Dhaka",
    });
  };

  const formatTime = (date) => {
    return new Date(date).toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Dhaka",
    });
  };

  const getStatusLabel = (status) => {
    const labels = {
      pending: "Awaiting decision",
      counter_declined: "Counter-offer declined",
      terms_updated: "Request terms changed",
      accepted: "Professional hired",
      closed: "Closed",
      withdrawn: "Withdrawn",
    };

    return labels[status] || status;
  };

  const pendingCount = quotations.filter(
    (quotation) => quotation.status === "pending"
  ).length;

  const acceptedCount = quotations.filter(
    (quotation) => quotation.status === "accepted"
  ).length;

  const sortedQuotations = [...quotations].sort((first, second) => {
    if (sortBy === "duration") {
      return (
        first.estimatedDurationMinutes -
        second.estimatedDurationMinutes ||
        first.price - second.price
      );
    }

    if (sortBy === "rating") {
      return (
        (second.providerRating?.averageRating || 0) -
          (first.providerRating?.averageRating || 0) ||
        (second.providerRating?.reviewCount || 0) -
          (first.providerRating?.reviewCount || 0) ||
        first.price - second.price
      );
    }

    if (sortBy === "availability") {
      const firstAvailable =
        first.availability?.available === true ? 0 : 1;
      const secondAvailable =
        second.availability?.available === true ? 0 : 1;

      return firstAvailable - secondAvailable || first.price - second.price;
    }

    if (sortBy === "experience") {
      return (
        (second.provider?.experienceYears || 0) -
          (first.provider?.experienceYears || 0) ||
        first.price - second.price
      );
    }

    if (sortBy === "portfolio") {
      return (
        (second.provider?.portfolioImages?.length || 0) -
          (first.provider?.portfolioImages?.length || 0) ||
        first.price - second.price
      );
    }

    return (
      first.price - second.price ||
      String(first._id).localeCompare(String(second._id))
    );
  });

  return (
    <div className="customer-quotations-page">
      {/* Top navigation */}

      <div className="quotations-topbar">
        <Link
          to="/customer/requests"
          className="request-back-link"
        >
          <ArrowLeft size={17} />
          <T>Back to My Requests</T>
        </Link>

        <span className="quotations-page-label">
          CUSTOMER WORKSPACE
        </span>
      </div>

      {/* Request summary */}

      {!loading && serviceRequest?.status === "active" && <Matches key={requestId} id={requestId} />}
      {!loading && serviceRequest && (
        <section className="quotation-request-summary">
          <div className="quotation-request-summary-heading">
            <CalendarDays size={20} />
            <span>REQUEST DETAILS</span>
          </div>

          <PriceRange category={serviceRequest.category} area={serviceRequest.area} />
              <h2>{serviceRequest.title}</h2>

          <div className="quotation-request-meta">
            <span>{serviceRequest.category}</span>

            <span>{formatDate(serviceRequest.preferredStart)}</span>

            <span>{formatTime(serviceRequest.preferredStart)}</span>
          </div>
        </section>
      )}

      {/* Page heading */}

      <section className="quotations-hero">
        <div className="quotations-hero-content">
          <span className="quotations-eyebrow">
            <Sparkles size={14} />
            FIND YOUR RIGHT PROFESSIONAL
          </span>

          <h1>
            <T>Compare offers.</T>
            <br />
            <span>Choose with confidence.</span>
          </h1>

          <p>
            Explore quotations from service professionals, compare
            their prices and estimated durations, and hire the
            professional who best fits your needs.
          </p>
        </div>

        <div className="quotations-hero-visual">
          <div className="quotations-hero-icon">
            <ClipboardList size={55} strokeWidth={1.3} />
          </div>

          <div className="hero-floating-badge">
            <ShieldCheck size={17} />
            Your choice, your control
          </div>
        </div>
      </section>

      {/* Notifications */}

      {error && (
        <div className="quotations-message quotations-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="quotations-retry-button"
            onClick={() => fetchData()}
          >
            <T>Try again</T>
          </button>
        </div>
      )}

      {success && (
        <div className="quotations-message quotations-success">
          <CheckCircle2 size={19} />
          <span>{success} Redirecting to your bookings...</span>
        </div>
      )}

      {liveUpdate && (
        <div className="quotations-message quotations-success">
          <CheckCircle2 size={19} />
          <span>{liveUpdate}</span>
        </div>
      )}

      {/* Summary */}

      {!loading && !error && (
        <section className="quotations-overview">
          <div className="quotations-overview-heading">
            <div>
              <span className="quotations-section-label">
                YOUR OFFERS
              </span>

              <h2><T>Quotation overview</T></h2>

              <p>
                Review every offer before making your decision.
              </p>
            </div>

            <div className="quotation-count-badge">
              <ClipboardList size={19} />
              {quotations.length}{" "}
              {quotations.length === 1 ? "Offer" : "Offers"}
            </div>
          </div>

          <div className="quotations-overview-stats">
            <div className="quotation-overview-stat">
              <span>Total received</span>
              <strong>{quotations.length}</strong>
            </div>

            <div className="quotation-overview-stat">
              <span>Awaiting decision</span>
              <strong>{pendingCount}</strong>
            </div>

            <div className="quotation-overview-stat">
              <span>Hired</span>
              <strong>{acceptedCount}</strong>
            </div>
          </div>
        </section>
      )}

      {/* Loading */}

      {loading ? (
        <div className="quotations-empty-state">
          <div className="quotations-loading-icon">
            <ClipboardList size={30} />
          </div>

          <h2><T>Finding your offers</T></h2>

          <p>
            Please wait while we retrieve quotations from
            professionals.
          </p>
        </div>
      ) : !error && quotations.length === 0 ? (
        /* Empty state */

        <div className="quotations-empty-state">
          <div className="quotations-empty-icon">
            <ClipboardList size={32} />
          </div>

          <h2><T>No quotations yet</T></h2>

          <p>
            Approved professionals haven't submitted offers for
            this request yet. Check back later.
          </p>

          <Link
            to="/customer/requests"
            className="quotations-back-button"
          >
            <T>Back to My Requests</T>
            <ArrowRight size={16} />
          </Link>
        </div>
      ) : !error ? (
        /* Quotation cards */

        <section className="quotations-list-section">
          <div className="quotations-list-heading">
            <div>
              <span className="quotations-section-label">
                PROFESSIONAL OFFERS
              </span>

              <h2><T>Compare professionals</T></h2>

              <p>
                Take a closer look at each professional's offer.
              </p>
            </div>

            <label className="quotation-sort-label">
              <Award size={16} />
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
                aria-label="Sort quotations"
              >
                <option value="price">Lowest price first</option>
                <option value="duration">Shortest duration first</option>
                <option value="rating">Highest rated first</option>
                <option value="experience">Most experienced first</option>
                <option value="portfolio">Largest portfolio first</option>
                <option value="availability">Available first</option>
              </select>
            </label>
          </div>

          {sortedQuotations.length > 1 && (
            <details className="visit-panel customer-kit customer-compare">
              <summary><T>Compare scope and warranties side by side</T></summary>
              <div className="visit-comparison" tabIndex={0}>
                {sortedQuotations.map(quote => <article key={quote._id}>
                  <strong>{quote.provider?.name}</strong>
                  <b>{formatPrice(quote.price)}</b><small>{quote.estimatedDurationMinutes} min</small>
                  <small>{quote.warrantyDays || 0} <T>warranty days</T></small>
                  <p>{quote.proposal}</p>
                </article>)}
              </div>
            </details>
          )}
          {sortedQuotations.length > 0 && (
            <div className="quotation-comparison-table">
              <div className="quotation-comparison-row quotation-comparison-head">
                <span>Professional</span>
                <span>Price</span>
                <span>Duration</span>
                <span>Rating</span>
                <span>Availability</span>
              </div>

              {sortedQuotations.map((quotation) => {
                const isAvailable =
                  quotation.availability?.available === true;
                const isVerified =
                  quotation.provider?.providerVerification === "approved" &&
                  quotation.provider?.isActive === true;
                const isAccepted = quotation.status === "accepted";
                const isPending = quotation.status === "pending";
                const canRespond = canUserRespondToQuotation(quotation, user);
                const averageRating =
                  Number(quotation.providerRating?.averageRating || 0);
                const reviewCount =
                  Number(quotation.providerRating?.reviewCount || 0);

                return (
                  <div
                    className="quotation-comparison-row"
                    key={`comparison-${quotation._id}`}
                  >
                    <strong>
                      {quotation.provider?.name || "Service Professional"}
                      {isVerified && (
                        <span className="quotation-comparison-verified">
                          <BadgeCheck size={14} />
                          Verified
                        </span>
                      )}
                    </strong>
                    <span>{formatPrice(quotation.price)}<br /><small>{quotation.warrantyDays || 0} <T>warranty days</T></small></span>
                    <span>
                      {formatDuration(
                        quotation.estimatedDurationMinutes
                      )}
                    </span>
                    <span className="comparison-rating">
                      <Star size={13} fill="currentColor" />
                      {reviewCount > 0
                        ? `${averageRating.toFixed(1)} (${reviewCount})`
                        : "No reviews"}
                    </span>
                    <span
                      className={
                        isAvailable || isAccepted
                          ? "comparison-available"
                          : "comparison-unavailable"
                      }
                    >
                      {isAccepted
                        ? "Hired"
                        : isAvailable
                          ? "Available"
                          : "Unavailable"}
                    </span>

                    {isPending && isAvailable && (
                      <button
                        type="button"
                        className="quotation-comparison-hire"
                        onClick={() => handleAccept(quotation)}
                        disabled={
                          acceptingId !== null ||
                          decliningId !== null ||
                          !canRespond
                        }
                      >
                        <T>Hire professional</T>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="quotations-list">
            {sortedQuotations.map((quotation, index) => {
              const isAccepted = quotation.status === "accepted";
              const isHiring = acceptingId === quotation._id;
              const isAvailable = quotation.availability?.available === true;
              const isVerified =
                quotation.provider?.providerVerification === "approved" &&
                quotation.provider?.isActive === true;

              const providerName =
                quotation.provider?.name || "Service Professional";
              const experienceYears =
                Number(quotation.provider?.experienceYears || 0);
              const providerSkills =
                Array.isArray(quotation.provider?.skills)
                  ? quotation.provider.skills.slice(0, 3)
                  : [];
              const portfolioImages =
                Array.isArray(quotation.provider?.portfolioImages)
                  ? quotation.provider.portfolioImages.slice(0, 4)
                  : [];
              const averageRating =
                Number(quotation.providerRating?.averageRating || 0);
              const reviewCount =
                Number(quotation.providerRating?.reviewCount || 0);

              return (
                <article
                  className={`quotation-card ${
                    isAccepted ? "quotation-accepted" : ""
                  }`}
                  key={quotation._id}
                >
                  {/* Card header */}

                  <div className="quotation-card-top">
                    <div className="quotation-provider">
                      <div className="quotation-provider-avatar">
                        <UserRound size={27} />
                      </div>

                      <div className="quotation-provider-info">
                        <span className="quotation-provider-label">
                          PROFESSIONAL #{index + 1}
                        </span>

                        <h3>{providerName}</h3>
                        {isVerified && (
                          <span className="quotation-provider-verified">
                            <BadgeCheck size={14} />
                            Verified professional
                          </span>
                        )}

                        <span className="quotation-provider-subtitle">
                          {experienceYears > 0
                            ? `${experienceYears} ${
                                experienceYears === 1 ? "year" : "years"
                              } of experience`
                            : "Experience not provided"}
                        </span>

                        {providerSkills.length > 0 && (
                          <span className="quotation-provider-skills">
                            {providerSkills.join(" · ")}
                          </span>
                        )}

                        <span className="quotation-provider-rating">
                          <Star size={12} fill="currentColor" />
                          {reviewCount > 0
                            ? `${averageRating.toFixed(1)} (${reviewCount} ${
                                reviewCount === 1 ? "review" : "reviews"
                              })`
                            : "No reviews yet"}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`quotation-status quotation-status-${quotation.status}`}
                    >
                      {getStatusLabel(quotation.status)}
                    </span>
                  </div>

                  {/* Price and duration */}

                  <div className="quotation-details">
                    <div className="quotation-detail quotation-price-detail">
                      <div className="quotation-detail-icon">
                        <Banknote size={21} />
                      </div>

                      <div>
                        <span>Quoted price</span>
                        <strong>
                          {formatPrice(quotation.price)}
                        </strong>
                      </div>
                    </div>

                    <div className="quotation-detail">
                      <div className="quotation-detail-icon">
                        <Clock3 size={21} />
                      </div>

                      <div>
                        <span>Estimated duration</span>
                        <strong>
                          {formatDuration(
                            quotation.estimatedDurationMinutes
                          )}
                        </strong>
                      </div>
                    </div>

                    <div className="quotation-detail">
                      <div
                        className={`quotation-detail-icon ${
                          isAvailable
                            ? "quotation-availability-available"
                            : "quotation-availability-conflict"
                        }`}
                      >
                        <CalendarDays size={21} />
                      </div>

                      <div>
                        <span>Requested time</span>
                        <strong
                          className={
                            isAvailable || isAccepted
                              ? "quotation-availability-available"
                              : "quotation-availability-conflict"
                          }
                        >
                          {isAccepted
                            ? "Hired"
                            : isAvailable
                              ? "Available"
                              : "Unavailable"}
                        </strong>
                        {!isAccepted && (
                          <small className="quotation-availability-message">
                            {quotation.availability?.workingWindowLabel && (
                              <>
                                Provider&apos;s working window:{" "}
                                {quotation.availability.workingWindowLabel}.{" "}
                              </>
                            )}
                            {quotation.availability?.policy ||
                              "Bookings must start and finish within the provider's working hours on the same calendar day."}
                            {!isAvailable && quotation.availability?.message
                              ? ` ${quotation.availability.message}`
                              : ""}
                          </small>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Proposal */}

                  <div className="quotation-proposal">
                    <div className="quotation-proposal-heading">
                      <ClipboardList size={16} />
                      <span>PROVIDER'S PROPOSAL</span>
                    </div>

                    <small>{quotation.warrantyDays || 0} <T>warranty days</T></small>
                    <p>{quotation.proposal}</p>
                  </div>

                  {portfolioImages.length > 0 && (
                    <div className="quotation-portfolio">
                      <div className="quotation-proposal-heading">
                        <Sparkles size={16} />
                        <span>PORTFOLIO</span>
                      </div>

                      <div className="quotation-portfolio-grid">
                        {portfolioImages.map((image, imageIndex) => (
                          <figure
                            key={image._id || `${image.imageUrl}-${imageIndex}`}
                          >
                            <img
                              src={getImageLink(image.imageUrl)}
                              alt={
                                image.caption ||
                                `${providerName} portfolio work`
                              }
                            />
                            {image.caption && (
                              <figcaption>{image.caption}</figcaption>
                            )}
                          </figure>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Footer */}

                  <QuotationNegotiationPanel
                    quotation={quotation}
                    user={user}
                    onCounterOffer={(price, message) =>
                      handleCounterOffer(quotation, price, message)
                    }
                    onAccept={() => handleAccept(quotation)}
                    onDecline={(reason) => handleDecline(quotation, reason)}
                    accepting={isHiring}
                    declining={decliningId === quotation._id}
                    acceptDisabled={!isAvailable}
                  />
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Trust information */}

      <section className="quotations-trust-note">
        <div className="quotations-trust-icon">
          <ShieldCheck size={22} />
        </div>

        <div>
          <strong>Make an informed hiring decision</strong>

          <p>
            Compare prices, estimated durations and proposals.
            Accepting an offer creates a booking with the selected
            professional.
          </p>
        </div>
      </section>

      {/* Footer navigation */}

      <div className="quotations-bottom-navigation">
        <Link to="/customer/requests">
          <ArrowLeft size={15} />
          <T>Return to My Requests</T>
        </Link>

        <Link to="/customer/bookings">
          <T>View My Bookings</T>
          <ArrowRight size={15} />
        </Link>
      </div>
    </div>
  );
}

export default RequestQuotations;


import { useEffect, useState } from "react";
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
} from "lucide-react";

import {
  getRequestQuotations,
  acceptQuotation,
} from "../../services/quotationService";

import { getMyServiceRequests } from "../../services/serviceRequestService";

function RequestQuotations() {
  const { requestId } = useParams();
  const navigate = useNavigate();

  const [quotations, setQuotations] = useState([]);
  const [serviceRequest, setServiceRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        setError("");

        const [quotationData, requestData] = await Promise.all([
          getRequestQuotations(requestId),
          getMyServiceRequests(),
        ]);

        setQuotations(quotationData.quotations || []);

        const currentRequest = (
          requestData.serviceRequests || []
        ).find((request) => request._id === requestId);

        if (!currentRequest) {
          throw new Error("Service request not found.");
        }

        setServiceRequest(currentRequest);
      } catch (error) {
        setError(
          error.response?.data?.message ||
            error.message ||
            "Unable to load request information."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [requestId]);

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

  return (
    <div className="customer-quotations-page">
      {/* Top navigation */}

      <div className="quotations-topbar">
        <Link
          to="/customer/requests"
          className="request-back-link"
        >
          <ArrowLeft size={17} />
          Back to My Requests
        </Link>

        <span className="quotations-page-label">
          CUSTOMER WORKSPACE
        </span>
      </div>

      {/* Request summary */}

      {!loading && serviceRequest && (
        <section className="quotation-request-summary">
          <div className="quotation-request-summary-heading">
            <CalendarDays size={20} />
            <span>REQUEST DETAILS</span>
          </div>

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
            Compare offers.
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
        <div className="quotations-message quotations-error">
          {error}
        </div>
      )}

      {success && (
        <div className="quotations-message quotations-success">
          <CheckCircle2 size={19} />
          <span>{success} Redirecting to your bookings...</span>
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

              <h2>Quotation overview</h2>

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

          <h2>Finding your offers</h2>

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

          <h2>No quotations yet</h2>

          <p>
            Approved professionals haven't submitted offers for
            this request yet. Check back later.
          </p>

          <Link
            to="/customer/requests"
            className="quotations-back-button"
          >
            Back to My Requests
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

              <h2>Compare professionals</h2>

              <p>
                Take a closer look at each professional's offer.
              </p>
            </div>

            <span className="quotation-sort-label">
              <Award size={16} />
              Sorted by price
            </span>
          </div>

          <div className="quotations-list">
            {quotations.map((quotation, index) => {
              const isAccepted = quotation.status === "accepted";
              const isPending = quotation.status === "pending";
              const isHiring = acceptingId === quotation._id;

              const providerName =
                quotation.provider?.name || "Service Professional";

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

                        <span className="quotation-provider-subtitle">
                          Service Professional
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
                  </div>

                  {/* Proposal */}

                  <div className="quotation-proposal">
                    <div className="quotation-proposal-heading">
                      <ClipboardList size={16} />
                      <span>PROVIDER'S PROPOSAL</span>
                    </div>

                    <p>{quotation.proposal}</p>
                  </div>

                  {/* Footer */}

                  <div className="quotation-card-footer">
                    {isAccepted ? (
                      <div className="quotation-hired-label">
                        <CheckCircle2 size={19} />

                        <div>
                          <strong>Professional hired</strong>

                          <span>
                            This quotation was accepted.
                          </span>
                        </div>
                      </div>
                    ) : isPending ? (
                      <button
                        className="quotation-hire-button"
                        onClick={() => handleAccept(quotation)}
                        disabled={acceptingId !== null}
                      >
                        {isHiring ? (
                          "Processing your booking..."
                        ) : (
                          <>
                            Hire this Professional
                            <ArrowRight size={18} />
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="quotation-closed-label">
                        This quotation is no longer available.
                      </div>
                    )}
                  </div>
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
          Return to My Requests
        </Link>

        <Link to="/customer/bookings">
          View My Bookings
          <ArrowRight size={15} />
        </Link>
      </div>
    </div>
  );
}

export default RequestQuotations;

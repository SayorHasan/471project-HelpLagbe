import { Templates } from "./ProviderTools";
import "../../components/customer/CustomerTools.css";
import { T } from "../../Language";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Search,
  RefreshCw,
  ClipboardList,
  MapPin,
  CalendarDays,
  Clock,
  UserRound,
  AlertCircle,
  BriefcaseBusiness,
  Send,
  X,
  CheckCircle2,
  Tag,
  ChevronDown,
  ArrowUpRight,
  Wallet,
  FileText,
  ShieldCheck,
} from "lucide-react";

import { getMarketplaceRequests } from "../../services/marketplaceService";
import { createQuotation } from "../../services/quotationService";
import "./find-requests.css";
import { useAuth } from "../../context/useAuth";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";

const emptyQuotationForm = {
  price: "",
  estimatedDurationMinutes: "",
  proposal: "",
};

function FindRequests() {
  const { workspaceVersion } = useAuth();
  const requestVersion = useRef(0);
  const socket = useRealtimeSocket();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeRequest = searchParams.get("requestId");
  const highlightedRequest = searchParams.get("request");
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [quotationError, setQuotationError] = useState("");
  const [submittedRequests, setSubmittedRequests] = useState([]);
  const [emptyMessage, setEmptyMessage] = useState("");

  const [formDataState, setFormDataState] = useState({
    requestId: null,
    values: emptyQuotationForm,
  });
  const formData = formDataState.requestId === activeRequest
    ? formDataState.values
    : emptyQuotationForm;
  const setFormData = (update) => {
    setFormDataState((current) => {
      const currentValues = current.requestId === activeRequest
        ? current.values
        : emptyQuotationForm;
      return {
        requestId: activeRequest,
        values: typeof update === "function"
          ? update(currentValues)
          : update,
      };
    });
  };

  useEffect(() => {
    if (!activeRequest || loading) return;
    document
      .getElementById(`provider-request-${activeRequest}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeRequest, loading, requests]);

  const fetchRequests = useCallback(async () => {
    const version = ++requestVersion.current;
    try {
      const data = await getMarketplaceRequests();
      if (version !== requestVersion.current) return;
      setRequests(data.serviceRequests || []);
      setEmptyMessage(data.message || "");
      setError("");
    } catch (err) {
      if (version !== requestVersion.current) return;
      setError(
        err.response?.data?.message ||
          "Failed to load service requests."
      );
    } finally {
      if (version === requestVersion.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  const refresh = useCallback(() => {
    setRefreshing(true);
    return fetchRequests();
  }, [fetchRequests]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) fetchRequests();
    });
    socket?.on("connect", refresh);
    socket?.on("request:updated", refresh);

    return () => {
      active = false;
      requestVersion.current += 1;
      socket?.off("connect", refresh);
      socket?.off("request:updated", refresh);
    };
  }, [fetchRequests, refresh, socket, workspaceVersion]);

  useEffect(() => {
    if (highlightedRequest && requests.some((request) => request._id === highlightedRequest)) {
      document
        .getElementById(`provider-request-${highlightedRequest}`)
        ?.scrollIntoView({ block: "center" });
    }
  }, [highlightedRequest, requests]);

  const formatDate = (date) =>
    new Date(date).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Dhaka",
    });

  const formatTime = (date) =>
    new Date(date).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Dhaka",
    });

  const openQuotationForm = (requestId) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set("requestId", requestId);
      return next;
    }, { replace: true });
    setQuotationError("");

    setFormDataState({ requestId, values: emptyQuotationForm });
  };

  const closeQuotationForm = () => {
    if (submitting) return;

    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("requestId");
      return next;
    }, { replace: true });
    setQuotationError("");
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleQuotationSubmit = async (e, requestId) => {
    e.preventDefault();

    const price = Number(formData.price);
    const duration = Number(formData.estimatedDurationMinutes);
    const proposal = formData.proposal.trim();

    if (!Number.isFinite(price) || price < 1) {
      setQuotationError("Please enter a valid price.");
      return;
    }

    if (
      !Number.isInteger(duration) ||
      duration < 15 ||
      duration > 1440
    ) {
      setQuotationError(
        "Duration must be between 15 and 1440 minutes."
      );
      return;
    }

    if (!proposal) {
      setQuotationError("Please add some notes for the customer.");
      return;
    }

    try {
      setSubmitting(true);
      setQuotationError("");

      await createQuotation(requestId, {
        price,
        warrantyDays: Number(formData.warrantyDays || 0),
        estimatedDurationMinutes: duration,
        proposal,
      });

      setSubmittedRequests((prev) =>
        prev.includes(requestId) ? prev : [...prev, requestId]
      );

      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete("requestId");
        return next;
      }, { replace: true });
      setFormDataState({ requestId, values: emptyQuotationForm });
    } catch (err) {
      setQuotationError(
        err.response?.data?.message ||
          "Failed to submit your quotation. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="find-requests-page">
        <div className="find-requests-state">
          <div className="find-requests-state-icon">
            <RefreshCw size={26} className="find-spin" />
          </div>
          <h3><T>Finding available requests</T></h3>
          <p>Loading new service opportunities...</p>
        </div>
      </div>
    );
  }

  if (error && requests.length === 0) {
    return (
      <div className="find-requests-page">
        <div className="find-requests-header">
          <div>
            <span className="dashboard-eyebrow">
              PROVIDER WORKSPACE
            </span>
            <h1><T>Find Service Requests</T></h1>
            <p>
              Discover new opportunities and connect with customers.
            </p>
          </div>
        </div>

        <div className="find-requests-state find-requests-error">
          <div className="find-requests-state-icon">
            <AlertCircle size={27} />
          </div>
          <h3><T>Unable to load requests</T></h3>
          <p>{error}</p>

          <button
            className="find-refresh-button"
            onClick={() => fetchRequests()}
          >
            <RefreshCw size={16} />
            <T>Try Again</T>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="find-requests-page">
      {/* Page header */}

      <div className="find-requests-header">
        <div>
          <span className="dashboard-eyebrow">
            PROVIDER WORKSPACE
          </span>

          <h1><T>Find Service Requests</T></h1>

          <p>
            Explore customer requirements and submit offers for
            services you can provide.
          </p>
        </div>

        <div className="find-requests-count">
          <ClipboardList size={18} />
          <div>
            <strong>{requests.length}</strong>
            <span>Available opportunities</span>
          </div>
        </div>
      </div>

      {/* Introduction */}

      <section className="find-opportunity-banner">
        <div className="find-opportunity-banner-icon">
          <BriefcaseBusiness size={28} />
        </div>

        <div>
          <h2><T>Your next opportunity starts here.</T></h2>
          <p>
            Review service requirements, prepare a competitive
            quotation, and let customers choose your service.
          </p>
        </div>

        <div className="find-opportunity-banner-decoration">
          <ArrowUpRight size={36} />
        </div>
      </section>

      {/* Opportunities section */}

      <section className="find-requests-section">
        <div className="find-requests-section-heading">
          <div>
            <span className="find-section-eyebrow">
              CUSTOMER REQUIREMENTS
            </span>

            <h2><T>Available Opportunities</T></h2>

            <p>
              Select a request to prepare your quotation.
            </p>
          </div>

          <button
            className="find-refresh-button"
            onClick={refresh}
            disabled={refreshing}
          >
            <RefreshCw
              size={16}
              className={refreshing ? "find-spin" : ""}
            />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {error && requests.length > 0 && (
          <div className="find-inline-error">
            <AlertCircle size={17} />
            {error}
          </div>
        )}

        {activeRequest &&
          !requests.some((request) => request._id === activeRequest) && (
            <div className="find-inline-error" role="status">
              This request is no longer available for quotations.
            </div>
          )}

        {requests.length === 0 ? (
          <div className="find-requests-state">
            <div className="find-requests-state-icon">
              <Search size={28} />
            </div>

            <h3><T>No service requests available</T></h3>

            <p>
              {emptyMessage ||
                "No open requests match your service categories and areas right now."}
            </p>

            <button
              className="find-refresh-button"
              onClick={refresh}
              disabled={refreshing}
            >
              <RefreshCw
                size={16}
                className={refreshing ? "find-spin" : ""}
              />
              <T>Check Again</T>
            </button>
          </div>
        ) : (
          <div className="find-requests-list">
            {requests.map((request) => {
              const isSubmitted =
                request.alreadyQuoted ||
                submittedRequests.includes(request._id);

              const isFormOpen = activeRequest === request._id;

              return (
                <article
                  id={`provider-request-${request._id}`}
                  className={`find-request-card ${
                    isFormOpen ? "find-request-card-active" : ""
                  } ${
                    activeRequest === request._id
                      ? "find-request-card-notified"
                      : ""
                  }`}
                  key={request._id}
                >
                  {/* Card heading */}

                  <div className="find-request-card-header">
                    <div className="find-request-title-group">
                      <div className="find-request-title-top">
                        <span className="find-request-category">
                          {request.category}
                        </span>

                        <span className="find-request-number">
                          {request.targetProvider ? "DIRECT REQUEST" : "OPEN REQUEST"}
                        </span>
                      </div>

                      {request.urgent && <strong className="visit-urgent"><T>Urgent repair</T></strong>}
                      {request.seriesId && <small>Visit {request.visitNumber} / {request.visitCount}</small>}
                      {request.requestedPackage && <p>{request.requestedPackage.tier} · ৳{request.requestedPackage.price} · {request.requestedPackage.scope}</p>}
                      <h3>{request.title}</h3>
                    </div>

                    <span className="find-request-status">
                      <span className="find-status-dot"></span>
                      Active
                    </span>
                  </div>

                  {/* Request details */}

                  <div className="find-request-details">
                    <div className="find-request-detail">
                      <div className="find-request-detail-icon">
                        <MapPin size={19} />
                      </div>

                      <div>
                        <span>Service Location</span>
                        <strong>
                          {request.customArea && `${request.customArea} · `}
                          {request.area ? `${request.area} · ` : ""}
                          {request.address || "Not provided"}
                        </strong>
                      </div>
                    </div>

                    <div className="find-request-detail">
                      <div className="find-request-detail-icon">
                        <CalendarDays size={19} />
                      </div>

                      <div>
                        <span>Preferred Date</span>
                        <strong>
                          {formatDate(request.preferredStart)}
                        </strong>
                      </div>
                    </div>

                    <div className="find-request-detail">
                      <div className="find-request-detail-icon">
                        <Clock size={19} />
                      </div>

                      <div>
                        <span>Preferred Time</span>
                        <strong>
                          {formatTime(request.preferredStart)}
                          <small>Dhaka time</small>
                        </strong>
                      </div>
                    </div>

                    <div className="find-request-detail">
                      <div className="find-request-detail-icon">
                        <BriefcaseBusiness size={19} />
                      </div>

                      <div>
                        <span>Expected Duration</span>
                        <strong>
                          {request.estimatedDurationMinutes} minutes
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Description */}

                  <div className="find-request-description">
                    <div className="find-request-description-heading">
                      <FileText size={17} />
                      <span>Customer's Requirements</span>
                    </div>

                    <p>
                      {request.description ||
                        "No additional description provided."}
                    </p>
                  </div>

                  {/* Customer information */}

                  <div className="find-request-bottom">
                    <div className="find-request-customer">
                      <div className="find-request-customer-icon">
                        <UserRound size={20} />
                      </div>

                      <div className="find-request-customer-info">
                        <span>Requested by</span>
                        <strong>
                          {request.customer?.name || "Customer"}
                        </strong>
                      </div>
                    </div>

                    {isSubmitted ? (
                      <div className="find-submitted-message">
                        <CheckCircle2 size={19} />
                        <span>Quotation submitted</span>
                      </div>
                    ) : (
                      <button
                        className={`find-quotation-button ${
                          isFormOpen ? "find-quotation-button-open" : ""
                        }`}
                        onClick={() =>
                          isFormOpen
                            ? closeQuotationForm()
                            : openQuotationForm(request._id)
                        }
                        disabled={submitting}
                      >
                        {isFormOpen ? (
                          <>
                            <X size={17} />
                            Close Form
                          </>
                        ) : (
                          <>
                            <Send size={17} />
                            Submit Quotation
                            <ChevronDown size={16} />
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Quotation form */}

                  {isFormOpen && (
                    <form
                      className="find-quotation-form"
                      onSubmit={(e) =>
                        handleQuotationSubmit(e, request._id)
                      }
                    >
                      <div className="find-quotation-form-heading">
                        <div className="find-form-heading-icon">
                          <Tag size={22} />
                        </div>

                        <div>
                          <span>NEW OFFER</span>
                          <h3><T>Prepare Your Quotation</T></h3>
                          <p>
                            Provide your price, estimated time, and
                            a clear proposal for the customer.
                          </p>
                        </div>
                      </div>

                      <Templates form={formData} apply={setFormData} />
                      <div className="find-quotation-fields">
                        <div className="find-quotation-field">
                          <label htmlFor={`price-${request._id}`}>
                            <Wallet size={16} />
                            <T>Your Quoted Price</T>
                          </label>

                          <div className="find-input-wrapper">
                            <span className="find-input-prefix">৳</span>

                            <input
                              id={`price-${request._id}`}
                              type="number"
                              name="price"
                              min="1"
                              step="1"
                              placeholder="Enter your price"
                              value={formData.price}
                              onChange={handleInputChange}
                              required
                            />
                          </div>

                          <small>
                            Enter the total amount you will charge.
                          </small>
                        </div>

                        <div className="find-quotation-field">
                          <label htmlFor={`duration-${request._id}`}>
                            <Clock size={16} />
                            <T>Estimated Completion Time</T>
                          </label>

                          <div className="find-input-wrapper">
                            <input
                              id={`duration-${request._id}`}
                              type="number"
                              name="estimatedDurationMinutes"
                              min="15"
                              max="1440"
                              step="1"
                              placeholder="e.g. 120"
                              value={
                                formData.estimatedDurationMinutes
                              }
                              onChange={handleInputChange}
                              required
                            />

                            <span className="find-input-suffix">
                              Minutes
                            </span>
                          </div>

                          <small>
                            Must be between 15 and 1440 minutes.
                          </small>
                        </div>

                        <label className="find-quotation-field">
                          <T>Warranty days (optional, 0–365)</T>
                          <input type="number" min="0" max="365" name="warrantyDays"
                            value={formData.warrantyDays ?? ""} onChange={handleInputChange} />
                        </label>
                        <div className="find-quotation-field find-quotation-proposal">
                          <label htmlFor={`proposal-${request._id}`}>
                            <FileText size={16} />
                            <T>Additional Notes</T>
                          </label>

                          <textarea
                            id={`proposal-${request._id}`}
                            name="proposal"
                            rows="5"
                            maxLength="1500"
                            placeholder="Describe how you will complete this service, what is included in your offer, and any important details the customer should know..."
                            value={formData.proposal}
                            onChange={handleInputChange}
                            required
                          />

                          <div className="find-proposal-footer">
                            <small>
                              Be clear about the service you are offering.
                            </small>

                            <span>
                              {formData.proposal.length}/1500
                            </span>
                          </div>
                        </div>
                      </div>

                      {quotationError && (
                        <div className="find-quotation-error">
                          <AlertCircle size={17} />
                          <span>{quotationError}</span>
                        </div>
                      )}

                      <div className="find-quotation-form-footer">
                        <div className="find-form-notice">
                          <ShieldCheck size={18} />
                          <span>
                            Your quotation will be sent to the customer
                            for review.
                          </span>
                        </div>

                        <div className="find-quotation-form-actions">
                          <button
                            type="button"
                            className="find-cancel-button"
                            onClick={closeQuotationForm}
                            disabled={submitting}
                          >
                            <T>Cancel</T>
                          </button>

                          <button
                            type="submit"
                            className="find-submit-button"
                            disabled={submitting}
                          >
                            {submitting ? (
                              <>
                                <RefreshCw
                                  size={16}
                                  className="find-spin"
                                />
                                <T>Submitting...</T>
                              </>
                            ) : (
                              <>
                                <Send size={16} />
                                Send Quotation
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default FindRequests;

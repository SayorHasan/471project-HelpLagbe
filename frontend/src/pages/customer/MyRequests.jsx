import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ClipboardList,
  CalendarDays,
  Clock3,
  ArrowUpRight,
  Plus,
  Wrench,
  Snowflake,
  ArrowDownUp,
  MapPin,
  Pencil,
  XCircle,
  Image,
  Banknote,
  Search,
  AlertCircle,
} from "lucide-react";

import {
  cancelServiceRequest,
  getMyServiceRequests,
} from "../../services/serviceRequestService";
import JobProgressTracker from "../../components/common/JobProgressTracker";
import { getImageLink } from "../../services/profileService";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import CancellationDialog from "../../components/common/CancellationDialog";
import "../activity-status-tabs.css";
import "./my-requests.css";

const loadCustomerRequests = async () => {
  const data = await getMyServiceRequests();
  const serviceRequests = data.serviceRequests || [];
  return {
    unlinkedBookingCount: data.unlinkedBookingCount || 0,
    duplicateBookingCount: data.duplicateBookingCount || 0,
    requests: serviceRequests.map((request) => {
      const bookingStatus = request.booking?.status;
      const status =
        bookingStatus === "cancelled"
          ? "cancelled"
          : bookingStatus === "completed"
            ? "completed"
            : bookingStatus === "in-progress"
              ? "in-progress"
              : request.booking
                ? "hired"
                : request.status;
      const progressStatus =
        bookingStatus === "cancelled"
          ? "cancelled"
          : bookingStatus === "in-progress" || bookingStatus === "completed"
            ? bookingStatus
            : bookingStatus === "confirmed"
              ? "booked"
              : request.progressStatus ||
                (status === "cancelled"
                  ? "cancelled"
                  : status === "hired"
                    ? "booked"
                    : request.quotationCount > 0
                      ? "quotation-received"
                      : "requested");

      return { ...request, status, progressStatus };
    }),
  };
};

function MyRequests() {
  const socket = useRealtimeSocket();
  const [requests, setRequests] = useState([]);
  const [unlinkedBookingCount, setUnlinkedBookingCount] = useState(0);
  const [duplicateBookingCount, setDuplicateBookingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancellingId, setCancellingId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [sortOrder, setSortOrder] = useState("soonest");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let active = true;
    loadCustomerRequests()
      .then(({
        requests: loadedRequests,
        unlinkedBookingCount: loadedUnlinkedBookingCount,
        duplicateBookingCount: loadedDuplicateBookingCount,
      }) => {
        if (active) {
          setRequests(loadedRequests);
          setUnlinkedBookingCount(loadedUnlinkedBookingCount);
          setDuplicateBookingCount(loadedDuplicateBookingCount);
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              "Unable to load your service requests."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!socket) return undefined;

    let active = true;
    const refresh = async () => {
      try {
        const {
          requests: loadedRequests,
          unlinkedBookingCount: loadedUnlinkedBookingCount,
          duplicateBookingCount: loadedDuplicateBookingCount,
        } = await loadCustomerRequests();
        if (active) {
          setRequests(loadedRequests);
          setUnlinkedBookingCount(loadedUnlinkedBookingCount);
          setDuplicateBookingCount(loadedDuplicateBookingCount);
        }
      } catch (requestError) {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              "Unable to load your service requests."
          );
        }
      }
    };

    socket.on("connect", refresh);
    socket.on("request:updated", refresh);
    socket.on("quotation:updated", refresh);
    socket.on("booking:created", refresh);
    socket.on("booking:updated", refresh);

    return () => {
      active = false;
      socket.off("connect", refresh);
      socket.off("request:updated", refresh);
      socket.off("quotation:updated", refresh);
      socket.off("booking:created", refresh);
      socket.off("booking:updated", refresh);
    };
  }, [socket]);

  const getStatusLabel = (status) => {
    const labels = {
      active: "Open",
      hired: "Booked",
      "in-progress": "In progress",
      completed: "Completed",
      cancelled: "Cancelled",
    };
    return labels[status] || status;
  };

  const formatDate = (date) =>
    new Date(date).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Dhaka",
    });

  const formatTime = (date) =>
    new Date(date).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Dhaka",
    });

  const handleRetry = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await loadCustomerRequests();
      setRequests(result.requests);
      setUnlinkedBookingCount(result.unlinkedBookingCount);
      setDuplicateBookingCount(result.duplicateBookingCount);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to load your service requests."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async (cancellationReason) => {
    const target = cancelTarget;
    let cancelledRequest;
    try {
      setCancellingId(target.requestId);
      setError("");
      const result = await cancelServiceRequest(
        target.requestId,
        cancellationReason
      );
      cancelledRequest = result.serviceRequest;
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to cancel this service request."
      );
      throw requestError;
    } finally {
      setCancellingId(null);
    }

    if (!cancelledRequest) return;

    setRequests((currentRequests) =>
      currentRequests.map((request) =>
        request._id === cancelledRequest._id
          ? {
              ...request,
              status: cancelledRequest.status,
              progressStatus: cancelledRequest.progressStatus,
              cancelledBy: cancelledRequest.cancelledBy || request.cancelledBy,
              cancelledAt: cancelledRequest.cancelledAt,
              cancellationReason: cancelledRequest.cancellationReason,
              statusHistory: cancelledRequest.statusHistory,
            }
          : request
      )
    );
    setCancelTarget(null);

    try {
      const refreshed = await loadCustomerRequests();
      setRequests(refreshed.requests);
      setUnlinkedBookingCount(refreshed.unlinkedBookingCount);
      setDuplicateBookingCount(refreshed.duplicateBookingCount);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "The request was cancelled, but the latest list could not be loaded."
      );
    }
  };

  const sortedRequests = [...requests].sort((a, b) => {
    const dateA = new Date(a.preferredStart).getTime();
    const dateB = new Date(b.preferredStart).getTime();
    if (!Number.isFinite(dateA)) return 1;
    if (!Number.isFinite(dateB)) return -1;
    return sortOrder === "soonest" ? dateA - dateB : dateB - dateA;
  });

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredRequests = sortedRequests.filter((request) => {
    const matchesStatus =
      statusFilter === "all" || request.status === statusFilter;
    const matchesSearch =
      !normalizedSearch ||
      [request.requestId, request.title, request.category]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedSearch));
    return matchesStatus && matchesSearch;
  });

  const filterOptions = [
    { key: "all", label: "All", count: requests.length, icon: ClipboardList },
    {
      key: "active",
      label: "Open",
      count: requests.filter((request) => request.status === "active").length,
      icon: Search,
    },
    {
      key: "hired",
      label: "Booked",
      count: requests.filter((request) => request.status === "hired").length,
      icon: Banknote,
    },
    {
      key: "in-progress",
      label: "In progress",
      count: requests.filter((request) => request.status === "in-progress").length,
      icon: Clock3,
    },
    {
      key: "completed",
      label: "Completed",
      count: requests.filter((request) => request.status === "completed").length,
      icon: CalendarDays,
    },
    {
      key: "cancelled",
      label: "Cancelled",
      count: requests.filter((request) => request.status === "cancelled").length,
      icon: XCircle,
    },
  ];
  return (
    <div className="customer-dashboard my-requests-page">
      <header className="my-requests-header">
        <Link
          to="/customer/dashboard"
          className="bookings-back-link"
        >
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>

        <div className="bookings-heading-content">
          <div className="my-requests-heading-copy">
          <span className="dashboard-eyebrow">CUSTOMER WORKSPACE</span>
          <h1>My Requests</h1>
            <p>
              Keep every request, quotation, and service update organized in
              one place.
            </p>
            <Link to="/customer/requests/new" className="request-create-cta">
              <Plus size={17} />
              Create a request
            </Link>
          </div>
          <div className="bookings-heading-icon" aria-hidden="true">
            <ClipboardList size={32} />
          </div>
        </div>
      </header>

      <section className="customer-recent">
        <div className="my-requests-toolbar">
          <div
            className="activity-status-tabs activity-status-tabs--requests"
            role="group"
            aria-label="Filter requests by status"
          >
            {filterOptions.map(({ key, label, count, icon: Icon }) => (
              <button
                type="button"
                key={key}
                className={`activity-status-tab ${
                  statusFilter === key ? "is-active" : ""
                }`}
                onClick={() => setStatusFilter(key)}
                aria-pressed={statusFilter === key}
              >
                <Icon size={15} />
                <span>{label}</span>
                <strong>{count}</strong>
              </button>
            ))}
          </div>
          <label className="my-requests-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search title, category, or ID"
              aria-label="Search service requests"
            />
          </label>
        </div>

        <div className="customer-section-heading">
          <div>
            <h2>All Service Requests</h2>
            <p>
              {loading
                ? "Loading your requests..."
                : `${filteredRequests.length} shown · ${requests.length} total`}
            </p>
          </div>
          {!loading && !error && requests.length > 0 && (
            <div className="request-sort-control">
              <ArrowDownUp size={17} />
              <select
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
                aria-label="Sort service requests by date"
              >
                <option value="soonest">Soonest First</option>
                <option value="latest">Latest First</option>
              </select>
            </div>
          )}
        </div>
        {(unlinkedBookingCount > 0 || duplicateBookingCount > 0) && (
          <div className="my-requests-data-warning" role="status">
            <AlertCircle size={18} />
            <span>
              {unlinkedBookingCount > 0 && (
                <>
                  {unlinkedBookingCount} booking
                  {unlinkedBookingCount === 1 ? " is" : "s are"} linked to
                  missing requests or requests outside your account.{" "}
                </>
              )}
              {duplicateBookingCount > 0 && (
                <>
                  {duplicateBookingCount} extra booking
                  {duplicateBookingCount === 1 ? " record shares" : " records share"}
                  {" "}a request that already has a booking.{" "}
                </>
              )}
              Review your bookings and contact support if this looks unexpected.
            </span>
            <Link to="/customer/bookings">Review bookings</Link>
          </div>
        )}

        {loading ? (
          <div className="customer-empty-state"><p>Loading your service requests...</p></div>
        ) : error && requests.length === 0 ? (
          <div className="customer-empty-state">
            <h3>Something went wrong</h3>
            <p>{error}</p>
            <button
              type="button"
              className="empty-state-button"
              onClick={handleRetry}
            >
              Try again
            </button>
          </div>
        ) : requests.length === 0 ? (
          <div className="customer-empty-state">
            <div className="empty-state-icon"><ClipboardList size={30} /></div>
            <h3>You haven&apos;t created any requests</h3>
            <p>Create a request to start receiving quotations from professionals.</p>
            <Link to="/customer/requests/new" className="empty-state-button">
              <Plus size={16} /> Create Your First Request
            </Link>
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="customer-empty-state">
            <h3>No matching requests</h3>
            <p>Try a different status filter or search term.</p>
            <button
              type="button"
              className="empty-state-button"
              onClick={() => {
                setStatusFilter("all");
                setSearchQuery("");
              }}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            {error && <div className="request-form-error" role="alert">{error}</div>}
            <div className="customer-request-list">
              {filteredRequests.map((request) => {
                const isAC = request.title?.toLowerCase().includes("ac");
                const RequestIcon = isAC ? Snowflake : Wrench;
                const isActive = request.status === "active";
                const hasBooking = Boolean(request.booking?._id);

                return (
                  <article className="customer-request-card" key={request._id}>
                    <div className={`request-service-icon ${isAC ? "ac-icon" : ""}`}>
                      <RequestIcon size={23} strokeWidth={1.8} />
                    </div>
                    <div className="request-main-info">
                      <div className="request-title-row">
                        <h3>{request.title || request.category}</h3>
                        <span className={`request-status status-${request.status}`}>
                          {getStatusLabel(request.status)}
                        </span>
                      </div>
                      <div className="request-details">
                        <span className="request-id">{request.requestId}</span>
                        <span className="request-detail-separator">•</span>
                        <span>{request.category}</span>
                        {request.targetProvider?.name && (
                          <span className="request-direct-label">Direct to {request.targetProvider.name}</span>
                        )}
                        <span className="request-detail-separator">•</span>
                        <span className="request-date"><CalendarDays size={14} />{formatDate(request.preferredStart)}</span>
                        <span className="request-detail-separator">•</span>
                        <span className="request-date"><Clock3 size={14} />{formatTime(request.preferredStart)}</span>
                        {request.budget != null && (
                          <>
                            <span className="request-detail-separator">•</span>
                            <span className="request-date"><Banknote size={14} />৳{Number(request.budget).toLocaleString("en-BD")}</span>
                          </>
                        )}
                        {request.referenceImages?.length > 0 && (
                          <>
                            <span className="request-detail-separator">•</span>
                            <span className="request-date"><Image size={14} />{request.referenceImages.length} reference image{request.referenceImages.length !== 1 ? "s" : ""}</span>
                          </>
                        )}
                      </div>
                      <div className="request-card-location">
                        <MapPin size={14} />
                        <span>{request.address}</span>
                        {request.coordinates && (
                          <>
                            <span className="request-coordinates">
                              ({Number(request.coordinates.lat).toFixed(5)}, {Number(request.coordinates.lng).toFixed(5)})
                            </span>
                            <a
                              href={`https://www.openstreetmap.org/?mlat=${request.coordinates.lat}&mlon=${request.coordinates.lng}#map=16/${request.coordinates.lat}/${request.coordinates.lng}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              View map
                            </a>
                          </>
                        )}
                      </div>
                      <p className="request-card-description">{request.description}</p>
                      {request.referenceImages?.length > 0 && (
                        <div className="request-reference-images">
                          {request.referenceImages.map((image, index) => (
                            <a
                              href={getImageLink(image)}
                              target="_blank"
                              rel="noreferrer"
                              key={`${request._id}-image-${index}`}
                            >
                              <img src={getImageLink(image)} alt={`Reference ${index + 1} for ${request.requestId}`} loading="lazy" />
                            </a>
                          ))}
                        </div>
                      )}
                      <JobProgressTracker
                        status={request.progressStatus || request.status}
                        history={request.statusHistory || []}
                      />
                      {request.status === "cancelled" && (
                        <div className="request-cancellation-note">
                          <strong>Cancellation recorded</strong>
                          <span>
                            {request.cancelledBy?.name
                              ? `Cancelled by ${request.cancelledBy.name}`
                              : request.booking?.cancelledBy?.name
                                ? `Cancelled by ${request.booking.cancelledBy.name}`
                              : "Cancelled"}
                            {(request.cancelledAt || request.booking?.cancelledAt)
                              ? ` · ${formatDate(
                                  request.cancelledAt || request.booking.cancelledAt
                                )}`
                              : ""}
                            {(request.cancellationReason ||
                              request.booking?.cancellationReason)
                              ? ` · ${
                                  request.cancellationReason ||
                                  request.booking.cancellationReason
                                }`
                              : ""}
                          </span>
                        </div>
                      )}
                    </div>
                    {(isActive || hasBooking) && (
                      <div className="request-card-actions">
                        {isActive && (
                          <>
                            <Link
                              to={`/customer/requests/${request.requestId}/edit`}
                              className="request-card-action"
                            >
                              <Pencil size={15} /> Edit
                            </Link>
                            <button
                              type="button"
                              className="request-card-action request-card-cancel"
                              onClick={() => setCancelTarget(request)}
                              disabled={cancellingId === request.requestId}
                            >
                              <XCircle size={15} />
                              {cancellingId === request.requestId
                                ? "Cancelling..."
                                : "Cancel"}
                            </button>
                          </>
                        )}
                        {isActive && (
                          <Link
                            to={`/customer/requests/${request._id}/quotations`}
                            className="request-card-action"
                          >
                            {request.quotationCount === 1
                              ? "1 Offer"
                              : `${request.quotationCount} Offers`}
                            <ArrowUpRight size={16} />
                          </Link>
                        )}
                        {hasBooking && (
                          <Link
                            to={`/customer/bookings/${request.booking._id}`}
                            className="request-card-action"
                          >
                            View Booking <ArrowUpRight size={16} />
                          </Link>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>
      {cancelTarget && (
        <CancellationDialog
          role="customer"
          subject="request"
          onClose={() => {
            if (!cancellingId) setCancelTarget(null);
          }}
          onConfirm={handleCancel}
        />
      )}
    </div>
  );
}

export default MyRequests;

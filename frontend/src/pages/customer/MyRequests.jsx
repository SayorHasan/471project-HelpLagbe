import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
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
} from "lucide-react";

import {
  cancelServiceRequest,
  getMyServiceRequests,
} from "../../services/serviceRequestService";
import { getRequestQuotations } from "../../services/quotationService";
import JobProgressTracker from "../../components/common/JobProgressTracker";
import { getImageLink } from "../../services/profileService";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";

const loadCustomerRequests = async () => {
  const data = await getMyServiceRequests();
  const serviceRequests = data.serviceRequests || [];
  return Promise.all(
    serviceRequests.map(async (request) => {
      if (request.status !== "active") {
        const bookingStatus = request.booking?.status;
        return {
          ...request,
          progressStatus:
            request.progressStatus ||
            (request.status === "cancelled"
              ? "cancelled"
              : bookingStatus === "completed" ||
                  bookingStatus === "in-progress"
                ? bookingStatus
                : "booked"),
          quotationCount: null,
        };
      }
      try {
        const quotationData = await getRequestQuotations(request._id);
        const quotations = Array.isArray(quotationData)
          ? quotationData
          : quotationData.quotations || [];
        return {
          ...request,
          progressStatus:
            request.progressStatus ||
            (quotations.length ? "quotation-received" : "requested"),
          quotationCount: quotations.length,
        };
      } catch {
        return { ...request, quotationCount: null };
      }
    })
  );
};

function MyRequests() {
  const socket = useRealtimeSocket();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancellingId, setCancellingId] = useState(null);
  const [sortOrder, setSortOrder] = useState("soonest");

  useEffect(() => {
    let active = true;
    loadCustomerRequests()
      .then((loadedRequests) => {
        if (active) setRequests(loadedRequests);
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
        const loadedRequests = await loadCustomerRequests();
        if (active) setRequests(loadedRequests);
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
      active: "Active",
      hired: "Professional hired",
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

  const handleCancel = async (request) => {
    if (
      !window.confirm(
        `Cancel request ${request.requestId}? Professionals will no longer be able to respond.`
      )
    ) {
      return;
    }
    try {
      setCancellingId(request.requestId);
      setError("");
      await cancelServiceRequest(request.requestId);
      setRequests(await loadCustomerRequests());
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to cancel this service request."
      );
    } finally {
      setCancellingId(null);
    }
  };

  const sortedRequests = [...requests].sort((a, b) => {
    const dateA = new Date(a.preferredStart).getTime();
    const dateB = new Date(b.preferredStart).getTime();
    if (!Number.isFinite(dateA)) return 1;
    if (!Number.isFinite(dateB)) return -1;
    return sortOrder === "soonest" ? dateA - dateB : dateB - dateA;
  });

  return (
    <div className="customer-dashboard">
      <section className="customer-welcome">
        <div>
          <span className="dashboard-eyebrow">CUSTOMER WORKSPACE</span>
          <h1>My Requests</h1>
          <p>Manage your service requests and compare quotations from professionals.</p>
        </div>
        <Link to="/customer/requests/new" className="customer-primary-button">
          <Plus size={18} /> Create Request
        </Link>
      </section>

      <section className="customer-recent">
        <div className="customer-section-heading">
          <div>
            <h2>All Service Requests</h2>
            <p>
              {loading
                ? "Loading your requests..."
                : `${requests.length} service request${requests.length !== 1 ? "s" : ""} in total`}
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

        {loading ? (
          <div className="customer-empty-state"><p>Loading your service requests...</p></div>
        ) : error && requests.length === 0 ? (
          <div className="customer-empty-state"><h3>Something went wrong</h3><p>{error}</p></div>
        ) : requests.length === 0 ? (
          <div className="customer-empty-state">
            <div className="empty-state-icon"><ClipboardList size={30} /></div>
            <h3>You haven&apos;t created any requests</h3>
            <p>Create a request to start receiving quotations from professionals.</p>
            <Link to="/customer/requests/new" className="empty-state-button">
              <Plus size={16} /> Create Your First Request
            </Link>
          </div>
        ) : (
          <>
            {error && <div className="request-form-error" role="alert">{error}</div>}
            <div className="customer-request-list">
              {sortedRequests.map((request) => {
                const isAC = request.title?.toLowerCase().includes("ac");
                const RequestIcon = isAC ? Snowflake : Wrench;
                const isActive = request.status === "active";
                const isHired = request.status === "hired";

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
                    </div>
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
                            onClick={() => handleCancel(request)}
                            disabled={cancellingId === request.requestId}
                          >
                            <XCircle size={15} />
                            {cancellingId === request.requestId ? "Cancelling..." : "Cancel"}
                          </button>
                        </>
                      )}
                      {isActive && (
                        <Link to={`/customer/requests/${request._id}/quotations`} className="request-card-action">
                          {request.quotationCount == null ? "View Offers" : `${request.quotationCount} Offers`}
                          <ArrowUpRight size={16} />
                        </Link>
                      )}
                      {isHired && (
                        <Link to="/customer/bookings" className="request-card-action">
                          View Booking <ArrowUpRight size={16} />
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export default MyRequests;

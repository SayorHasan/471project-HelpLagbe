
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
} from "lucide-react";

import { getMyServiceRequests } from "../../services/serviceRequestService";
import { getRequestQuotations } from "../../services/quotationService";

function MyRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Date sorting state
  const [sortOrder, setSortOrder] = useState("soonest");

  useEffect(() => {
    const fetchRequests = async () => {
      try {
        setLoading(true);
        setError("");

        const data = await getMyServiceRequests();
        const serviceRequests = data.serviceRequests || [];

        const requestsWithCounts = await Promise.all(
          serviceRequests.map(async (request) => {
            try {
              const quotationData = await getRequestQuotations(
                request._id
              );

              const quotations = Array.isArray(quotationData)
                ? quotationData
                : quotationData.quotations || [];

              return {
                ...request,
                quotationCount: quotations.length,
              };
            } catch {
              return {
                ...request,
                quotationCount: null,
              };
            }
          })
        );

        setRequests(requestsWithCounts);
      } catch (error) {
        setError(
          error.response?.data?.message ||
            "Unable to load your service requests."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchRequests();
  }, []);

  const getStatusLabel = (status) => {
    const labels = {
      open: "Open",
      hired: "Professional hired",
      cancelled: "Cancelled",
      completed: "Completed",
    };

    return labels[status] || status;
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
    return new Date(date).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Dhaka",
    });
  };

  // Sort requests by preferred service date
  const sortedRequests = [...requests].sort((a, b) => {
    const dateA = new Date(a.preferredStart).getTime();
    const dateB = new Date(b.preferredStart).getTime();

    // Keep requests with invalid dates at the bottom
    if (!Number.isFinite(dateA)) return 1;
    if (!Number.isFinite(dateB)) return -1;

    return sortOrder === "soonest"
      ? dateA - dateB
      : dateB - dateA;
  });

  return (
    <div className="customer-dashboard">
      {/* Page Header */}

      <section className="customer-welcome">
        <div>
          <span className="dashboard-eyebrow">
            CUSTOMER WORKSPACE
          </span>

          <h1>My Requests</h1>

          <p>
            Manage your service requests and compare quotations from
            professionals.
          </p>
        </div>

        <Link
          to="/customer/requests/new"
          className="customer-primary-button"
        >
          <Plus size={18} />
          Create Request
        </Link>
      </section>

      {/* Requests List */}

      <section className="customer-recent">
        <div className="customer-section-heading">
          <div>
            <h2>All Service Requests</h2>

            <p>
              {loading
                ? "Loading your requests..."
                : `${requests.length} service request${
                    requests.length !== 1 ? "s" : ""
                  } in total`}
            </p>
          </div>

          {/* Date Sorting Dropdown */}

          {!loading && !error && requests.length > 0 && (
            <div className="request-sort-control">
              <ArrowDownUp size={17} />

              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                aria-label="Sort service requests by date"
              >
                <option value="soonest">Soonest First</option>
                <option value="latest">Latest First</option>
              </select>
            </div>
          )}
        </div>

        {loading ? (
          <div className="customer-empty-state">
            <p>Loading your service requests...</p>
          </div>
        ) : error ? (
          <div className="customer-empty-state">
            <h3>Something went wrong</h3>
            <p>{error}</p>
          </div>
        ) : requests.length === 0 ? (
          <div className="customer-empty-state">
            <div className="empty-state-icon">
              <ClipboardList size={30} />
            </div>

            <h3>You haven't created any requests</h3>

            <p>
              Create a service request to start receiving quotations
              from professionals.
            </p>

            <Link
              to="/customer/requests/new"
              className="empty-state-button"
            >
              <Plus size={16} />
              Create Your First Request
            </Link>
          </div>
        ) : (
          <div className="customer-request-list">
            {sortedRequests.map((request) => {
              const isAC = request.title
                ?.toLowerCase()
                .includes("ac");

              const RequestIcon = isAC ? Snowflake : Wrench;

              const isHired =
                request.status === "hired" ||
                request.status === "completed";

              const requestLink = isHired
                ? "/customer/bookings"
                : `/customer/requests/${request._id}/quotations`;

              const actionLabel = isHired
                ? "View Booking"
                : "View Quotations";

              return (
                <Link
                  to={requestLink}
                  className="customer-request-card"
                  key={request._id}
                >
                  <div
                    className={`request-service-icon ${
                      isAC ? "ac-icon" : ""
                    }`}
                  >
                    <RequestIcon
                      size={23}
                      strokeWidth={1.8}
                    />
                  </div>

                  <div className="request-main-info">
                    <div className="request-title-row">
                      <h3>{request.title}</h3>

                      <span
                        className={`request-status status-${request.status}`}
                      >
                        {getStatusLabel(request.status)}
                      </span>
                    </div>

                    <div className="request-details">
                      <span>{request.category}</span>

                      <span className="request-detail-separator">
                        •
                      </span>

                      <span>
                        {request.quotationCount == null
                          ? "Offers unavailable"
                          : `${request.quotationCount} ${
                              request.quotationCount === 1
                                ? "quotation"
                                : "quotations"
                            }`}
                      </span>

                      <span className="request-detail-separator">
                        •
                      </span>

                      <span className="request-date">
                        <CalendarDays size={14} />
                        {formatDate(request.preferredStart)}
                      </span>

                      <span className="request-detail-separator">
                        •
                      </span>

                      <span className="request-date">
                        <Clock3 size={14} />
                        {formatTime(request.preferredStart)}
                      </span>
                    </div>
                  </div>

                  <div className="request-card-arrow">
                    <span>{actionLabel}</span>
                    <ArrowUpRight size={19} />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default MyRequests;

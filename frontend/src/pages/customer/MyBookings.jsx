 
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  MapPin,
  UserRound,
  Phone,
  Receipt,
  CheckCircle2,
  XCircle,
  LoaderCircle,
  BriefcaseBusiness,
  AlertCircle,
  ShieldCheck,
} from "lucide-react";
 
import {
  getCustomerBookings,
  updateBookingStatus,
} from "../../services/bookingService";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import CancellationDialog from "../../components/common/CancellationDialog";
 
const loadCustomerBookingData = () => getCustomerBookings();
 
function MyBookings() {
  const socket = useRealtimeSocket();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState("");
  const [cancelTarget, setCancelTarget] = useState(null);
 
  // Booking filter
  const [activeFilter, setActiveFilter] = useState("all");
 
  const fetchBookings = useCallback(async () => {
    try {
      const bookingData = await loadCustomerBookingData();
      setBookings(bookingData.bookings || []);
      setError("");
    } catch (error) {
      setError(
        error.response?.data?.message ||
          "Unable to load your bookings."
      );
    } finally {
      setLoading(false);
    }
  }, []);
 
  useEffect(() => {
    let active = true;
    loadCustomerBookingData()
      .then((bookingData) => {
        if (!active) return;
        setBookings(bookingData.bookings || []);
        setError("");
      })
      .catch((error) => {
        if (active) {
          setError(
            error.response?.data?.message ||
              "Unable to load your bookings."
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

    const refresh = () => fetchBookings();
    socket.on("connect", refresh);
    socket.on("booking:created", refresh);
    socket.on("booking:updated", refresh);

    return () => {
      socket.off("connect", refresh);
      socket.off("booking:created", refresh);
      socket.off("booking:updated", refresh);
    };
  }, [fetchBookings, socket]);
 
  const formatDate = (date) => {
    return new Date(date).toLocaleDateString("en-GB", {
      timeZone: "Asia/Dhaka",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };
 
  const formatTime = (date) => {
    return new Date(date).toLocaleTimeString("en-US", {
      timeZone: "Asia/Dhaka",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };
 
  const formatPrice = (price) => {
    return `৳${Number(price).toLocaleString("en-BD")}`;
  };
 
  const getStatusLabel = (status) => {
    const labels = {
      confirmed: "Confirmed",
      "in-progress": "In Progress",
      completed: "Completed",
      cancelled: "Cancelled",
    };
 
    return labels[status] || status;
  };
 
  const getStatusIcon = (status) => {
    const icons = {
      confirmed: ShieldCheck,
      "in-progress": Clock3,
      completed: CheckCircle2,
      cancelled: XCircle,
    };
 
    return icons[status] || AlertCircle;
  };
 
  const handleCancel = async (cancellationReason) => {
    try {
      setActionLoading(cancelTarget._id);
      setError("");
      await updateBookingStatus(cancelTarget._id, {
        status: "cancelled",
        cancellationReason,
      });
      await fetchBookings();
      setCancelTarget(null);
    } catch (error) {
      setError(
        error.response?.data?.message || "Unable to cancel this booking."
      );
      throw error;
    } finally {
      setActionLoading("");
    }
  };
 
  const getStatusClass = (status) => {
    return `booking-status status-${status}`;
  };
 
  // Booking statistics
  const activeBookings = bookings.filter(
    (booking) =>
      booking.status === "confirmed" || booking.status === "in-progress"
  ).length;
 
  const completedBookings = bookings.filter(
    (booking) => booking.status === "completed"
  ).length;
 
  const cancelledBookings = bookings.filter(
    (booking) => booking.status === "cancelled"
  ).length;
 
  // Filter bookings according to selected statistic
  const filteredBookings = bookings
    .filter((booking) => {
      switch (activeFilter) {
        case "active":
          return (
            booking.status === "confirmed" ||
            booking.status === "in-progress"
          );
        case "completed":
          return booking.status === "completed";
        case "cancelled":
          return booking.status === "cancelled";
        case "all":
        default:
          return true;
      }
    })
    .sort((bookingA, bookingB) => {
      const startA = new Date(bookingA.startTime).getTime();
      const startB = new Date(bookingB.startTime).getTime();
      if (!Number.isFinite(startA)) return 1;
      if (!Number.isFinite(startB)) return -1;

      const terminalA = ["completed", "cancelled"].includes(bookingA.status);
      const terminalB = ["completed", "cancelled"].includes(bookingB.status);
      if (activeFilter === "completed" || activeFilter === "cancelled") {
        return startB - startA;
      }
      if (terminalA !== terminalB) return terminalA ? 1 : -1;
      return terminalA ? startB - startA : startA - startB;
    });
 
  // Update selected filter
  const handleFilterChange = (filter) => {
    setActiveFilter(filter);
  };
 
  const filterLabels = {
    all: "All Bookings",
    active: "Active Bookings",
    completed: "Completed Bookings",
    cancelled: "Cancelled Bookings",
  };
 
  return (
    <div className="my-bookings-page">
      {/* Page heading */}
 
      <div className="bookings-page-header">
        <Link
          to="/customer/dashboard"
          className="bookings-back-link"
        >
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>
 
        <div className="bookings-heading-content">
          <div>
            <span className="dashboard-eyebrow">
              CUSTOMER WORKSPACE
            </span>
 
            <h1>My Bookings</h1>
 
            <p>
              Manage your hired professionals and keep track of
              your service bookings.
            </p>
            <Link to="/customer/requests" className="bookings-request-link">
              View my service requests <ArrowRight size={15} />
            </Link>
          </div>
 
          <div className="bookings-heading-icon">
            <BriefcaseBusiness size={34} />
          </div>
        </div>
      </div>
 
      {/* Booking statistics - CLICKABLE FILTERS */}
 
      <section className="bookings-summary">
 
        {/* Total Bookings */}
 
        <button
          type="button"
          className={`booking-summary-card booking-summary-card-button ${
            activeFilter === "all" ? "summary-selected" : ""
          }`}
          onClick={() => handleFilterChange("all")}
          aria-pressed={activeFilter === "all"}
        >
          <div className="booking-summary-icon summary-total-icon">
            <BriefcaseBusiness size={21} />
          </div>
 
          <div>
            <span>Total Bookings</span>
            <h3>{loading ? "..." : bookings.length}</h3>
          </div>
        </button>
 
        {/* Active Bookings */}
 
        <button
          type="button"
          className={`booking-summary-card booking-summary-card-button ${
            activeFilter === "active" ? "summary-selected" : ""
          }`}
          onClick={() => handleFilterChange("active")}
          aria-pressed={activeFilter === "active"}
        >
          <div className="booking-summary-icon summary-active-icon">
            <Clock3 size={21} />
          </div>
 
          <div>
            <span>Active Bookings</span>
            <h3>{loading ? "..." : activeBookings}</h3>
          </div>
        </button>
 
        {/* Completed Bookings */}
 
        <button
          type="button"
          className={`booking-summary-card booking-summary-card-button ${
            activeFilter === "completed" ? "summary-selected" : ""
          }`}
          onClick={() => handleFilterChange("completed")}
          aria-pressed={activeFilter === "completed"}
        >
          <div className="booking-summary-icon summary-completed-icon">
            <CheckCircle2 size={21} />
          </div>
 
          <div>
            <span>Completed</span>
            <h3>{loading ? "..." : completedBookings}</h3>
          </div>
        </button>
 
        {/* Cancelled Bookings */}
 
        <button
          type="button"
          className={`booking-summary-card booking-summary-card-button ${
            activeFilter === "cancelled" ? "summary-selected" : ""
          }`}
          onClick={() => handleFilterChange("cancelled")}
          aria-pressed={activeFilter === "cancelled"}
        >
          <div className="booking-summary-icon summary-cancelled-icon">
            <XCircle size={21} />
          </div>
 
          <div>
            <span>Cancelled Bookings</span>
            <h3>{loading ? "..." : cancelledBookings}</h3>
          </div>
        </button>
 
      </section>
 
      {/* Booking history */}
 
      <section className="bookings-list-section">
        <div className="bookings-section-heading">
          <div>
            <span className="bookings-section-eyebrow">
              YOUR SERVICE ACTIVITY
            </span>
 
            <h2>Booking History</h2>
 
            <p>
              {activeFilter === "all"
                ? "Your current and previous service bookings."
                : `Showing ${filterLabels[activeFilter].toLowerCase()}.`}
            </p>
          </div>
 
          {!loading && !error && bookings.length > 0 && (
            <span className="bookings-total-label">
              {filteredBookings.length}{" "}
              {filteredBookings.length === 1
                ? "booking"
                : "bookings"}
            </span>
          )}
        </div>
 
        {error && bookings.length > 0 && (
          <div className="request-form-error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bookings-message">
            <LoaderCircle size={27} />
            <p>Loading your bookings...</p>
          </div>
        ) : error && bookings.length === 0 ? (
          <div className="bookings-message">
            <XCircle size={28} />
            <h3>Something went wrong</h3>
            <p>{error}</p>
 
            <button onClick={fetchBookings}>
              Try Again
            </button>
          </div>
        ) : bookings.length === 0 ? (
          <div className="bookings-message">
            <BriefcaseBusiness size={35} />
            <h3>No bookings yet</h3>
 
            <p>
              Once you hire a professional, your bookings will
              appear here.
            </p>
 
            <Link to="/customer/requests/new">
              Find a Service
              <ArrowRight size={16} />
            </Link>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="bookings-message">
            <BriefcaseBusiness size={35} />
 
            <h3>No {filterLabels[activeFilter].toLowerCase()} found</h3>
 
            <p>
              There are no bookings in this category right now.
            </p>
 
            <button
              type="button"
              onClick={() => handleFilterChange("all")}
            >
              View All Bookings
            </button>
          </div>
        ) : (
          <div className="bookings-list">
            {filteredBookings.map((booking) => {
              const StatusIcon = getStatusIcon(booking.status);
 
              return (
                <article
                  className={`booking-card booking-card-${booking.status}`}
                  key={booking._id}
                >
                  {/* Card heading */}
 
                  <div className="booking-card-header">
                    <div className="booking-title-group">
                      <span className="booking-category">
                        {booking.request?.category || "Service"}
                      </span>
 
                      <h3>
                        {booking.request?.title || "Service Booking"}
                      </h3>
                    </div>
 
                    <span className={getStatusClass(booking.status)}>
                      <StatusIcon size={14} />
                      {getStatusLabel(booking.status)}
                    </span>
                  </div>
 
                  {/* Active booking indicator */}
 
                  {booking.status === "confirmed" && (
                    <div className="booking-active-indicator">
                      <span className="booking-active-dot" />
                      Your booking is confirmed
                    </div>
                  )}
 
                  {booking.status === "in-progress" && (
                    <div className="booking-progress-indicator">
                      <Clock3 size={15} />
                      This service is currently in progress
                    </div>
                  )}
 
                  {/* Schedule and location */}
 
                  <div className="booking-card-details">
                    <div className="booking-info-item">
                      <div className="booking-info-icon">
                        <CalendarDays size={17} />
                      </div>
 
                      <div>
                        <span>Service date</span>
                        <strong>
                          {formatDate(booking.startTime)}
                        </strong>
                      </div>
                    </div>
 
                    <div className="booking-info-item">
                      <div className="booking-info-icon">
                        <Clock3 size={17} />
                      </div>
 
                      <div>
                        <span>Scheduled time</span>
                        <strong>
                          {formatTime(booking.startTime)} –{" "}
                          {formatTime(booking.endTime)}
                        </strong>
                      </div>
                    </div>
 
                    <div className="booking-info-item booking-location-item">
                      <div className="booking-info-icon">
                        <MapPin size={17} />
                      </div>
 
                      <div>
                        <span>Service location</span>
                        <strong>
                          {booking.request?.address ||
                            "Address unavailable"}
                        </strong>
                      </div>
                    </div>
                  </div>
 
                  {/* Provider information */}
 
                  <div className="booking-provider">
                    <div className="booking-provider-icon">
                      <UserRound size={22} />
                    </div>
 
                    <div className="booking-provider-info">
                      <span>Service Professional</span>
 
                      <strong>
                        {booking.provider?.name || "Professional"}
                      </strong>
 
                      {booking.provider?.phone && (
                        <small>
                          <Phone size={13} />
                          {booking.provider.phone}
                        </small>
                      )}
                    </div>
                  </div>
 
                  {/* Price and action */}
 
                  <div className="booking-card-footer">
                    <div className="booking-price">
                      <span>Agreed Price</span>
                      <strong>
                        {formatPrice(booking.agreedPrice)}
                      </strong>
                    </div>
 
                    {["confirmed", "in-progress"].includes(booking.status) && (
                      <button
                        type="button"
                        className="booking-cancel-button"
                        onClick={() => setCancelTarget(booking)}
                        disabled={actionLoading === booking._id}
                      >
                        {actionLoading === booking._id
                          ? "Cancelling..."
                          : "Cancel Booking"}
                      </button>
                    )}
                  </div>
 
                  {/* Cancellation details */}
 
                  {booking.status === "cancelled" && (
                    <div className="booking-cancellation-info">
                      <XCircle size={18} />
 
                      <div>
                        <strong>Booking cancelled</strong>
                        <small>
                          {booking.cancelledBy?.name
                            ? `Cancelled by ${booking.cancelledBy.name}`
                            : "Cancellation recorded"}
                          {booking.cancelledAt
                            ? ` · ${formatDate(booking.cancelledAt)}`
                            : ""}
                        </small>
 
                        <p>
                          {booking.cancellationReason ||
                            "No cancellation reason was provided."}
                        </p>
                      </div>
                    </div>
                  )}
 
                  {/* Reference */}
 
                  <div className="booking-reference">
                    <Receipt size={14} />
                    <span>Booking ID: {booking._id}</span>
                    <Link
                      to={`/customer/bookings/${booking._id}`}
                      className="booking-details-link"
                    >
                      View details
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
 
      {/* Bottom navigation */}
 
      <div className="bookings-bottom-link">
        <Link to="/customer/dashboard">
          <ArrowLeft size={15} />
          Return to dashboard
        </Link>
 
        <Link to="/customer/requests/new">
          Find another service
          <ArrowRight size={15} />
        </Link>
      </div>
      {cancelTarget && (
        <CancellationDialog
          role="customer"
          subject="booking"
          onClose={() => {
            if (!actionLoading) setCancelTarget(null);
          }}
          onConfirm={handleCancel}
        />
      )}
    </div>
  );
}
 
export default MyBookings;
 
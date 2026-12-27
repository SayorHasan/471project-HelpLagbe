import { BookingFilters } from "../../components/WorkspaceTools";
import { matchesBooking, taka } from "../../components/workspaceFormat";
import { T } from "../../Language";
 
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ReportProblemLink from "../complaints/ReportProblemLink";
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
import { downloadBookingCalendar } from "../../utils/calendar";
import JobProgressTracker from "../../components/common/JobProgressTracker";
import "../activity-status-tabs.css";
import "./my-bookings.css";
 
const loadCustomerBookingData = () => getCustomerBookings();

function MyBookings() {
  const socket = useRealtimeSocket();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState("");
  const [cancelTarget, setCancelTarget] = useState(null);
 
  // Booking filter
  const [filters,setFilters] = useState({ q:"", from:"", to:"" });
  const [activeFilter, setActiveFilter] = useState("upcoming");
 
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
 
  const bookingCounts = {
    upcoming: bookings.filter((booking) => booking.status === "confirmed").length,
    "in-progress": bookings.filter((booking) => booking.status === "in-progress").length,
    completed: bookings.filter((booking) => booking.status === "completed").length,
    cancelled: bookings.filter((booking) => booking.status === "cancelled").length,
  };

  const filteredBookings = bookings.filter(job => matchesBooking(job, filters))
    .filter((booking) => {
      switch (activeFilter) {
        case "upcoming":
          return booking.status === "confirmed";
        case "in-progress":
          return booking.status === "in-progress";
        case "completed":
          return booking.status === "completed";
        case "cancelled":
          return booking.status === "cancelled";
        default:
          return false;
      }
    })
    .sort((bookingA, bookingB) => {
      const startA = new Date(bookingA.startTime).getTime();
      const startB = new Date(bookingB.startTime).getTime();
      if (!Number.isFinite(startA)) return 1;
      if (!Number.isFinite(startB)) return -1;

      if (activeFilter === "completed" || activeFilter === "cancelled") {
        return startB - startA;
      }
      return startA - startB;
    });
 
  const handleFilterChange = (filter) => {
    setActiveFilter(filter);
  };
 
  const filterLabels = {
    upcoming: "Upcoming",
    "in-progress": "In Progress",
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
          <T>Back to Dashboard</T>
        </Link>
 
        <div className="bookings-heading-content">
          <div>
            <span className="dashboard-eyebrow">
              CUSTOMER WORKSPACE
            </span>
 
            <h1><T>My Bookings</T></h1>
 
            <p>
              Manage your hired professionals and keep track of
              your service bookings.
            </p>
            <Link to="/customer/requests" className="bookings-request-link">
              <T>View my service requests</T> <ArrowRight size={15} />
            </Link>
          </div>
 
          <div className="bookings-heading-icon">
            <BriefcaseBusiness size={34} />
          </div>
        </div>
      </div>
 
      <BookingFilters value={filters} change={setFilters} />
      <nav
        className="activity-status-tabs activity-status-tabs--bookings"
        aria-label="Filter bookings by status"
      >
        {[
          { id: "upcoming", label: "Upcoming", icon: CalendarDays },
          { id: "in-progress", label: "In Progress", icon: Clock3 },
          { id: "completed", label: "Completed", icon: CheckCircle2 },
          { id: "cancelled", label: "Cancelled", icon: XCircle },
        ].map(({ id, label, icon: Icon }) => (
          <button
            type="button"
            aria-pressed={activeFilter === id}
            className={`activity-status-tab ${activeFilter === id ? "is-active" : ""}`}
            key={id}
            onClick={() => handleFilterChange(id)}
          >
            <Icon size={16} />
            <span><T>{label}</T></span>
            <strong>{loading ? "—" : bookingCounts[id]}</strong>
          </button>
        ))}
      </nav>
 
      {/* Booking history */}
 
      <section className="bookings-list-section" id="bookings-tab-panel">
        <div className="bookings-section-heading">
          <div>
            <span className="bookings-section-eyebrow">
              YOUR SERVICE ACTIVITY
            </span>
 
            <h2><T>Booking History</T></h2>
 
            <p>
              {`Showing ${filterLabels[activeFilter].toLowerCase()}.`}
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
            <p className="workspace-skeleton" role="status">Loading your bookings...</p>
          </div>
        ) : error && bookings.length === 0 ? (
          <div className="bookings-message">
            <XCircle size={28} />
            <h3><T>Something went wrong</T></h3>
            <p>{error}</p>
 
            <button onClick={fetchBookings}>
              <T>Try Again</T>
            </button>
          </div>
        ) : bookings.length === 0 ? (
          <div className="bookings-message">
            <BriefcaseBusiness size={35} />
            <h3><T>No bookings yet</T></h3>
 
            <p>
              Once you hire a professional, your bookings will
              appear here.
            </p>
 
            <Link to="/customer/requests/new">
              <T>Find a Service</T>
              <ArrowRight size={16} />
            </Link>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="bookings-message">
            <BriefcaseBusiness size={35} />
 
            <h3>No {filterLabels[activeFilter].toLowerCase()} <T>found</T></h3>
 
            <p>
              Try another status or reset your search and date filters.
            </p>
 
            <button
              type="button"
              onClick={() => { setFilters({ q:"",from:"",to:"" }); handleFilterChange("all"); }}
            >
              <T>View All Bookings</T>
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
 
                  <JobProgressTracker
                    status={booking.progressStatus || booking.status}
                    history={booking.statusHistory || []}
                  />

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
                        {taka(booking.agreedPrice)}
                      </strong>
                    </div>
 
                    {["confirmed", "in-progress"].includes(booking.status) && (
                      <div className="booking-card-actions">
                        <button
                          type="button"
                          className="booking-calendar-button"
                          onClick={() => downloadBookingCalendar(booking)}
                        >
                          <CalendarDays size={15} />
                          <T>Add to calendar</T>
                        </button>
                        <button
                          type="button"
                          className="booking-cancel-button"
                          onClick={() => setCancelTarget(booking)}
                          disabled={actionLoading === booking._id}
                        >
                          {actionLoading === booking._id
                            ? "Cancelling..."
                            : "Cancel booking"}
                        </button>
                      </div>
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
                    <ReportProblemLink bookingId={booking._id} />
                    <Link
                      to={`/customer/bookings/${booking._id}`}
                      className="booking-details-link"
                    >
                      <T>{booking.reschedule?.status === "pending" ? "Review time change"
                        : booking.status === "completed" ? "Details & invoice"
                        : booking.status === "in-progress" ? (booking.workSubmittedAt ? "Review completed work" : "Track job & chat")
                        : (booking.status === "confirmed" && booking.arrivedAt &&
                          (booking.earlyStartRequest?.status === "approved" || new Date(booking.startTime) <= new Date()))
                          ? "Job code & chat"
                          : booking.status !== "confirmed" ? "View details"
                          : booking.arrivedAt ? "Provider has arrived" : booking.onTheWayAt ? "Provider on the way" : "Track job & chat"}</T>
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
          <T>Return to dashboard</T>
        </Link>
 
        <Link to="/customer/requests/new">
          <T>Find another service</T>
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

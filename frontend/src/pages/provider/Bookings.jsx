import { BookingFilters } from "../../components/WorkspaceTools";
import { matchesBooking, taka } from "../../components/workspaceFormat";
import { T } from "../../Language";
import { VerifyDialog } from "../booking/Verification";
 
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ReportProblemLink from "../complaints/ReportProblemLink";
import {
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
  RefreshCw,
  Play,
} from "lucide-react";

import "../activity-status-tabs.css";
import "./bookings.css";
import {
  getProviderBookings,
  requestVerification,
  requestEarlyStart,
  updateBookingStatus,
} from "../../services/bookingService";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import CancellationDialog from "../../components/common/CancellationDialog";

const sortBookings = (bookings) => {
  const sortedBookings = [...bookings];
  const statusPriority = {
    "in-progress": 1,
    confirmed: 2,
    completed: 3,
    cancelled: 4,
  };

  sortedBookings.sort((a, b) => {
    const priorityA = statusPriority[a.status] || 5;
    const priorityB = statusPriority[b.status] || 5;

    if (priorityA !== priorityB) {
      return priorityA - priorityB;
    }

    if (a.status === "confirmed" || a.status === "in-progress") {
      return new Date(a.startTime) - new Date(b.startTime);
    }

    return new Date(b.updatedAt) - new Date(a.updatedAt);
  });
  return sortedBookings;
};

function displayBookings(data) {
  const offset = Date.now() - (data.serverTime ?? Date.now());
  return sortBookings((data.bookings || []).map(job => ({
    ...job, codeReadyUntil: job.codeExpiresAt ? Date.parse(job.codeExpiresAt) + offset : 0,
  })));
}

function ProviderBookings() {
  const [target, setTarget] = useState(null);
  const socket = useRealtimeSocket();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [now, setNow] = useState(() => Date.now());
 
  // Booking filter
  const [filters,setFilters] = useState({ q:"", from:"", to:"" });
  const [activeFilter, setActiveFilter] = useState("all");
 
  const fetchBookings = useCallback(async () => {
    try {
      const data = await getProviderBookings();
      setBookings(displayBookings(data));
      setError("");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to load your bookings."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
 
  useEffect(() => {
    let active = true;
    getProviderBookings()
      .then((data) => {
        if (active) {
          setBookings(displayBookings(data));
          setError("");
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err.response?.data?.message ||
              "Failed to load your bookings."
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
    socket.on("booking:code-issued", refresh);

    return () => {
      socket.off("connect", refresh);
      socket.off("booking:created", refresh);
      socket.off("booking:updated", refresh);
    socket.off("booking:code-issued", refresh);
    };
  }, [fetchBookings, socket]);
 
  const formatDate = (date) => {
    if (!date) return "Date unavailable";
 
    return new Date(date).toLocaleDateString("en-BD", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Dhaka",
    });
  };
 
  const formatTime = (date) => {
    if (!date) return "Time unavailable";
 
    return new Date(date).toLocaleTimeString("en-BD", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Dhaka",
    });
  };
 
  const getStatusLabel = (status) => {
    const labels = {
      confirmed: "Upcoming",
      "in-progress": "In Progress",
      completed: "Completed",
      cancelled: "Cancelled",
    };
 
    return labels[status] || status;
  };
 
  const handleStatusUpdate = async (bookingId, status, otp) => {
    if (!otp && status === "completed") {
      const confirmed = window.confirm(
        "Are you sure you want to mark this service as completed?"
      );
 
      if (!confirmed) return;
    }
 
    if (!otp) {
      setError("");
      const job = bookings.find(item => item._id === bookingId);
      setTarget({ bookingId, status, customer: job?.customer?.name });
      if (job?.codeReadyUntil > now) return;
      requestVerification(bookingId, status).catch(() => setError("Ask the customer to open Booking Details manually."));
      return;
    }
    try {
      setUpdatingId(bookingId);
      setError("");
 
      await updateBookingStatus(bookingId, {
        status, otp,
      });
 
      await fetchBookings();
    } catch (err) {
      throw new Error(err.response?.data?.message || "Failed to update booking status.", { cause: err });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleStart = async (booking) => {
    if (booking.earlyStartRequest?.status === "approved" || now >= new Date(booking.startTime).getTime()) {
      await handleStatusUpdate(booking._id, "in-progress");
      return;
    }

    try {
      setUpdatingId(booking._id);
      setError("");
      await requestEarlyStart(booking._id);
      await fetchBookings();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to request an early start."
      );
    } finally {
      setUpdatingId(null);
    }
  };
 
  const handleCancel = async (cancellationReason) => {
    try {
      setUpdatingId(cancelTarget._id);
      setError("");
      await updateBookingStatus(cancelTarget._id, {
        status: "cancelled",
        cancellationReason,
      });
      await fetchBookings();
      setCancelTarget(null);
    } catch (cancelError) {
      setError(
        cancelError.response?.data?.message ||
          "Unable to cancel this booking."
      );
      throw cancelError;
    } finally {
      setUpdatingId(null);
    }
  };
 
  // Booking statistics
 
  const totalBookings = bookings.length;
 
  const upcomingBookings = bookings.filter(
    (booking) => booking.status === "confirmed"
  ).length;
 
  const activeBookings = bookings.filter(
    (booking) => booking.status === "in-progress"
  ).length;
 
  const completedBookings = bookings.filter(
    (booking) => booking.status === "completed"
  ).length;
 
  const cancelledBookings = bookings.filter(
    (booking) => booking.status === "cancelled"
  ).length;
 
  // Summary cards with filter identifiers
 
  const summary = [
    {
      id: "all",
      label: "Total Bookings",
      value: totalBookings,
      icon: BriefcaseBusiness,
      description: "All assigned bookings",
    },
    {
      id: "upcoming",
      label: "Upcoming Jobs",
      value: upcomingBookings,
      icon: CalendarDays,
      description: "Confirmed services",
    },
    {
      id: "active",
      label: "In Progress",
      value: activeBookings,
      icon: Clock3,
      description: "Currently active jobs",
    },
    {
      id: "completed",
      label: "Completed",
      value: completedBookings,
      icon: CheckCircle2,
      description: "Successfully finished",
    },
    {
      id: "cancelled",
      label: "Cancelled",
      value: cancelledBookings,
      icon: XCircle,
      description: "Cancelled bookings",
    },
  ];
 
  // Filter bookings according to selected summary card
 
  const filteredBookings = bookings.filter(job => matchesBooking(job, filters)).filter((booking) => {
    switch (activeFilter) {
      case "upcoming":
        return booking.status === "confirmed";
 
      case "active":
        return booking.status === "in-progress";
 
      case "completed":
        return booking.status === "completed";
 
      case "cancelled":
        return booking.status === "cancelled";
 
      case "all":
      default:
        return true;
    }
  });
 
  const filterLabels = {
    all: "All Assigned Jobs",
    upcoming: "Upcoming Jobs",
    active: "In Progress Jobs",
    completed: "Completed Jobs",
    cancelled: "Cancelled Jobs",
  };
 
  return (
    <div className="provider-bookings-page">
 
      {target && <VerifyDialog target={target} close={() => setTarget(null)}
        submit={otp => handleStatusUpdate(target.bookingId, target.status, otp)} />}
      {/* Page Header */}
 
      <section className="provider-bookings-header">
        <div>
          <span className="dashboard-eyebrow">
            PROVIDER WORKSPACE
          </span>
 
          <h1><T>My Bookings</T></h1>
 
          <p>
            Manage your confirmed services and keep track of your work.
          </p>
        </div>
 
        <div className="provider-bookings-header-actions">
          <Link to="/provider/requests" className="provider-bookings-refresh">
            <T>Find Requests</T>
          </Link>
          <Link to="/provider/quotations" className="provider-bookings-refresh">
            <T>My Quotations</T>
          </Link>
          <button
            className="provider-bookings-refresh"
            onClick={fetchBookings}
            disabled={loading}
          >
            <RefreshCw
              size={17}
              className={loading ? "loading-spinner" : ""}
            />
            <T>Refresh</T>
          </button>
        </div>
      </section>
 
      {/* Clickable Booking Statistics */}
 
      <BookingFilters value={filters} change={setFilters} />
      <nav
        className="activity-status-tabs activity-status-tabs--provider-bookings"
        aria-label="Filter bookings by status"
      >
        {summary.map((item) => {
          const Icon = item.icon;
          const isSelected = activeFilter === item.id;
 
          return (
            <button
              type="button"
              className={`activity-status-tab ${isSelected ? "is-active" : ""}`}
              key={item.id}
              onClick={() => setActiveFilter(item.id)}
              aria-pressed={isSelected}
            >
              <Icon size={16} aria-hidden="true" />
              <span><T>{item.label}</T></span>
              <strong>{loading ? "—" : item.value}</strong>
            </button>
          );
        })}
      </nav>
 
      {/* Error Message */}
 
      {error && (
        <div className="provider-booking-error">
          <AlertCircle size={19} />
          <span>{error}</span>
        </div>
      )}
 
      {/* Booking List */}
 
      <section className="provider-booking-list-section">
        <div className="provider-booking-section-heading">
          <div>
            <h2>{filterLabels[activeFilter]}</h2>
 
            <p>
              View customer information and manage your service bookings.
            </p>
          </div>
 
          <span>
            {filteredBookings.length}{" "}
            {filteredBookings.length === 1
              ? "booking"
              : "bookings"}
          </span>
        </div>
 
        {loading ? (
          <div className="provider-booking-state">
            <LoaderCircle
              className="loading-spinner"
              size={30}
            />
            <p className="workspace-skeleton" role="status">Loading your bookings...</p>
          </div>
        ) : bookings.length === 0 ? (
          <div className="provider-booking-state">
            <BriefcaseBusiness size={38} />
 
            <h3><T>No bookings yet</T></h3>
 
            <p>
              When a customer hires you, your assigned bookings will
              appear here.
            </p>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="provider-booking-state">
            <BriefcaseBusiness size={38} />
 
            <h3>No {filterLabels[activeFilter].toLowerCase()} <T>found</T></h3>
 
            <p>
              Try another status or reset your search and date filters.
            </p>
 
            <button
              type="button"
              onClick={() => { setFilters({ q:"",from:"",to:"" }); setActiveFilter("all"); }}
            >
              <T>View All Bookings</T>
            </button>
          </div>
        ) : (
          <div className="provider-booking-list">
            {filteredBookings.map((booking) => {
              const customer = booking.customer;
              const request = booking.request;
 
              const isUpdating = updatingId === booking._id;
 
              const beforeStart =
                now < new Date(booking.startTime).getTime() && booking.earlyStartRequest?.status !== "approved";
              const earlyStartStatus = booking.earlyStartRequest?.status;
              const canRequestEarlyStart =
                beforeStart && !earlyStartStatus;
              const waitingForCustomer = earlyStartStatus === "pending";
              const declinedEarlyStart = earlyStartStatus === "declined";
              const canStartService = !beforeStart;
 
              return (
                <article
                  className="provider-booking-card"
                  key={booking._id}
                >
                  {/* Card Header */}
 
                  <div className="provider-booking-card-header">
                    <div>
                      <span className="provider-booking-category">
                        {request?.category || "Service"}
                      </span>
 
                      <h3>
                        {request?.title || booking.jobTitle || "Service request"}
                      </h3>
                      <small>#{booking._id.slice(-8).toUpperCase()}</small>
                      {booking.codeReadyUntil > now && (
                        <strong className="job-code-ready"><T>{booking.status === "confirmed"
                          ? "Start code ready" : "Completion code ready"}</T></strong>
                      )}
                    </div>
 
                    <span
                      className={`provider-booking-status ${booking.status}`}
                    >
                      {getStatusLabel(booking.status)}
                    </span>
                  </div>
 
                  {/* Booking Details */}
 
                  <div className="provider-booking-details">
                    <div className="provider-booking-detail">
                      <CalendarDays size={18} />
 
                      <div>
                        <span>Scheduled date</span>
                        <strong>
                          {formatDate(booking.startTime)}
                        </strong>
                      </div>
                    </div>
 
                    <div className="provider-booking-detail">
                      <Clock3 size={18} />
 
                      <div>
                        <span>Service time</span>
                        <strong>
                          {formatTime(booking.startTime)} –{" "}
                          {formatTime(booking.endTime)}
                        </strong>
                      </div>
                    </div>
 
                    <div className="provider-booking-detail">
                      <MapPin size={18} />
 
                      <div>
                        <span>Service location</span>
                        <strong>
                          {request?.address || "Address unavailable"}
                        </strong>
                      </div>
                    </div>
 
                    <div className="provider-booking-detail">
                      <Receipt size={18} />
 
                      <div>
                        <span>Agreed payment</span>
                        <strong>
                          {taka(booking.agreedPrice)}
                        </strong>
                      </div>
                    </div>
                  </div>
 
                  {/* Customer Information */}
 
                  <div className="provider-booking-customer">
                    <div className="provider-booking-customer-avatar">
                      <UserRound size={21} />
                    </div>
 
                    <div className="provider-booking-customer-info">
                      <span><T>Customer</T></span>
 
                      <strong>
                        {customer?.name || "Customer"}
                      </strong>
                    </div>
 
                    {customer?.phone && (
                      <a
                        href={`tel:${customer.phone}`}
                        className="provider-booking-phone"
                      >
                        <Phone size={16} />
                        {customer.phone}
                      </a>
                    )}
                  </div>
 
                  {/* Service Description */}
 
                  {request?.description && (
                    <div className="provider-booking-description">
                      <span>Service description</span>
                      <p>{request.description}</p>
                    </div>
                  )}
 
                  {/* Cancellation Information */}
 
                  {booking.status === "cancelled" && (
                    <div className="provider-booking-cancellation">
                      <XCircle size={17} />
 
                      <div>
                        <strong>Booking cancelled</strong>
 
                        <p>
                          {booking.cancellationReason ||
                            "No cancellation reason provided."}
                        </p>
                        <small>
                          {booking.cancelledBy?.name
                            ? `Cancelled by ${booking.cancelledBy.name}`
                            : "Cancellation recorded"}
                          {booking.cancelledAt
                            ? ` · ${formatDate(booking.cancelledAt)}`
                            : ""}
                        </small>
                      </div>
                    </div>
                  )}
 
                  {/* Card Footer */}
 
                  <div className="provider-booking-card-footer">
                    <span className="provider-booking-id">
                      ID: {booking._id.slice(-8).toUpperCase()}
                    </span>
 
                    <ReportProblemLink bookingId={booking._id} />
                    <Link
                      to={`/provider/bookings/${booking._id}`}
                      className="booking-details-link"
                    >
                      <T>{booking.reschedule?.status === "pending" ? "Review time change"
                        : booking.status === "completed" ? "Details & invoice" : "View details"}</T>
                    </Link>
 
                    <div className="provider-booking-actions">
 
                      {/* Confirmed Booking Actions */}
 
                      {booking.status === "confirmed" && (
                        <>
                          <button
                            type="button"
                            className="provider-booking-cancel"
                            onClick={() => setCancelTarget(booking)}
                            disabled={isUpdating}
                          >
                            <T>Cancel</T>
                          </button>
 
                          {!booking.arrivedAt ? <Link className="provider-booking-start" to={"/provider/bookings/" + booking._id}><T>Update travel</T></Link> : (
                          <button
                            className="provider-booking-start"
                            onClick={() => handleStart(booking)}
                            disabled={
                              isUpdating ||
                              (beforeStart && !canRequestEarlyStart)
                            }
                            title={
                              canRequestEarlyStart
                                ? "Ask the customer to approve an early start"
                                : waitingForCustomer
                                  ? "Waiting for the customer to decide"
                                  : declinedEarlyStart && beforeStart
                                    ? `Available from ${formatDate(
                                        booking.startTime
                                      )} at ${formatTime(booking.startTime)}`
                                    : "Start this service"
                            }
                          >
                            {isUpdating ? (
                              <LoaderCircle size={16} />
                            ) : (
                              <Play size={16} />
                            )}
 
                            {canStartService
                              ? "Start Service"
                              : waitingForCustomer
                                ? "Waiting for Customer"
                                : canRequestEarlyStart
                                  ? "Request Early Start"
                                  : "Start at Scheduled Time"}
                          </button>
                          )}
                        </>
                      )}
 
                      {/* In Progress Actions */}
 
                      {booking.status === "in-progress" && (
                        <>
                          <button
                            type="button"
                            className="provider-booking-cancel"
                            onClick={() => setCancelTarget(booking)}
                            disabled={isUpdating}
                          >
                            <T>Cancel</T>
                          </button>
                          {!booking.workSubmittedAt ? <Link className="provider-booking-complete" to={"/provider/bookings/" + booking._id}><T>Submit work</T></Link> : (
                          <button
                            type="button"
                            className="provider-booking-complete"
                            onClick={() =>
                              handleStatusUpdate(booking._id, "completed")
                            }
                            disabled={isUpdating}
                          >
                            {isUpdating ? (
                              <LoaderCircle size={16} />
                            ) : (
                              <CheckCircle2 size={17} />
                            )}
                            <T>Complete Service</T>
                          </button>
                          )}
                        </>
                      )}
 
                      {/* Completed Status */}
 
                      {booking.status === "completed" && (
                        <span className="provider-booking-finished">
                          <CheckCircle2 size={17} />
                          Job completed
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
      {cancelTarget && (
        <CancellationDialog
          role="provider"
          subject="booking"
          onClose={() => {
            if (!updatingId) setCancelTarget(null);
          }}
          onConfirm={handleCancel}
        />
      )}
    </div>
  );
}
 
export default ProviderBookings;

 
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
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
 
import {
  getProviderBookings,
  updateBookingStatus,
} from "../../services/bookingService";
 
function ProviderBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
 
  // Booking filter
  const [activeFilter, setActiveFilter] = useState("all");
 
  const fetchBookings = async () => {
    try {
      setLoading(true);
      setError("");
 
      const data = await getProviderBookings();
      const sortedBookings = [...(data.bookings || [])];
 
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
 
        if (
          a.status === "confirmed" ||
          a.status === "in-progress"
        ) {
          return new Date(a.startTime) - new Date(b.startTime);
        }
 
        return new Date(b.updatedAt) - new Date(a.updatedAt);
      });
 
      setBookings(sortedBookings);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to load your bookings."
      );
    } finally {
      setLoading(false);
    }
  };
 
  useEffect(() => {
    fetchBookings();
  }, []);
 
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
 
  const formatPrice = (price) => {
    return `৳${Number(price || 0).toLocaleString("en-BD")}`;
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
 
  const handleStatusUpdate = async (
    bookingId,
    status,
    cancellationReason = ""
  ) => {
    if (status === "completed") {
      const confirmed = window.confirm(
        "Are you sure you want to mark this service as completed?"
      );
 
      if (!confirmed) return;
    }
 
    try {
      setUpdatingId(bookingId);
      setError("");
 
      await updateBookingStatus(bookingId, {
        status,
        ...(status === "cancelled" && {
          cancellationReason,
        }),
      });
 
      await fetchBookings();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to update booking status."
      );
    } finally {
      setUpdatingId(null);
    }
  };
 
  const handleCancel = (bookingId) => {
    const reason = window.prompt(
      "Please enter a reason for cancelling this booking:"
    );
 
    if (reason === null) return;
 
    if (!reason.trim()) {
      setError("A cancellation reason is required.");
      return;
    }
 
    if (reason.trim().length > 500) {
      setError(
        "Cancellation reason cannot exceed 500 characters."
      );
      return;
    }
 
    handleStatusUpdate(
      bookingId,
      "cancelled",
      reason.trim()
    );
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
 
  const filteredBookings = bookings.filter((booking) => {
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
 
      {/* Page Header */}
 
      <section className="provider-bookings-header">
        <div>
          <span className="dashboard-eyebrow">
            PROVIDER WORKSPACE
          </span>
 
          <h1>My Bookings</h1>
 
          <p>
            Manage your confirmed services and keep track of your work.
          </p>
        </div>
 
        <button
          className="provider-bookings-refresh"
          onClick={fetchBookings}
          disabled={loading}
        >
          <RefreshCw
            size={17}
            className={loading ? "loading-spinner" : ""}
          />
          Refresh
        </button>
      </section>
 
      {/* Clickable Booking Statistics */}
 
      <section className="provider-booking-summary">
        {summary.map((item) => {
          const Icon = item.icon;
          const isSelected = activeFilter === item.id;
 
          return (
            <button
              type="button"
              className={`provider-booking-stat ${
                isSelected ? "provider-stat-selected" : ""
              }`}
              key={item.id}
              onClick={() => setActiveFilter(item.id)}
              aria-pressed={isSelected}
            >
              <div className="provider-booking-stat-top">
                <div className="provider-booking-stat-icon">
                  <Icon size={20} />
                </div>
 
                <span>{item.label}</span>
              </div>
 
              <h2>{loading ? "..." : item.value}</h2>
 
              <p>{item.description}</p>
            </button>
          );
        })}
      </section>
 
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
            <p>Loading your bookings...</p>
          </div>
        ) : bookings.length === 0 ? (
          <div className="provider-booking-state">
            <BriefcaseBusiness size={38} />
 
            <h3>No bookings yet</h3>
 
            <p>
              When a customer hires you, your assigned bookings will
              appear here.
            </p>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="provider-booking-state">
            <BriefcaseBusiness size={38} />
 
            <h3>No {filterLabels[activeFilter].toLowerCase()} found</h3>
 
            <p>
              There are no bookings in this category right now.
            </p>
 
            <button
              type="button"
              onClick={() => setActiveFilter("all")}
            >
              View All Bookings
            </button>
          </div>
        ) : (
          <div className="provider-booking-list">
            {filteredBookings.map((booking) => {
              const customer = booking.customer;
              const request = booking.request;
 
              const isUpdating = updatingId === booking._id;
 
              const canStartService =
                new Date() >= new Date(booking.startTime);
 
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
                        {request?.title || "Service request"}
                      </h3>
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
                          {formatPrice(booking.agreedPrice)}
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
                      <span>Customer</span>
 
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
                      </div>
                    </div>
                  )}
 
                  {/* Card Footer */}
 
                  <div className="provider-booking-card-footer">
                    <span className="provider-booking-id">
                      ID: {booking._id.slice(-8).toUpperCase()}
                    </span>
 
                    <Link
                      to={`/provider/bookings/${booking._id}`}
                      className="booking-details-link"
                    >
                      View details
                    </Link>
 
                    <div className="provider-booking-actions">
 
                      {/* Confirmed Booking Actions */}
 
                      {booking.status === "confirmed" && (
                        <>
                          <button
                            className="provider-booking-cancel"
                            onClick={() =>
                              handleCancel(booking._id)
                            }
                            disabled={isUpdating}
                          >
                            Cancel
                          </button>
 
                          <button
                            className="provider-booking-start"
                            onClick={() =>
                              handleStatusUpdate(
                                booking._id,
                                "in-progress"
                              )
                            }
                            disabled={
                              isUpdating || !canStartService
                            }
                            title={
                              !canStartService
                                ? `Available from ${formatDate(
                                    booking.startTime
                                  )} at ${formatTime(
                                    booking.startTime
                                  )}`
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
                              : "Not Started Yet"}
                          </button>
                        </>
                      )}
 
                      {/* In Progress Actions */}
 
                      {booking.status === "in-progress" && (
                        <button
                          className="provider-booking-complete"
                          onClick={() =>
                            handleStatusUpdate(
                              booking._id,
                              "completed"
                            )
                          }
                          disabled={isUpdating}
                        >
                          {isUpdating ? (
                            <LoaderCircle size={16} />
                          ) : (
                            <CheckCircle2 size={17} />
                          )}
 
                          Complete Service
                        </button>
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
    </div>
  );
}
 
export default ProviderBookings;
 
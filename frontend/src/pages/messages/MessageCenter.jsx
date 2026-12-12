import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarDays,
  MessageCircle,
  UserRound,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import {
  getCustomerBookings,
  getProviderBookings,
} from "../../services/bookingService";
import "./message-center.css";

const formatDate = (date) => {
  if (!date) return "Schedule not available";
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) return "Schedule not available";
  return parsedDate.toLocaleDateString("en-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  });
};

function MessageCenter() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const isProvider = user.role === "provider";

  useEffect(() => {
    let active = true;
    const fetchBookings = isProvider ? getProviderBookings : getCustomerBookings;

    fetchBookings()
      .then((data) => {
        if (active) {
          setBookings(
            (data.bookings || []).filter((booking) =>
              ["confirmed", "in-progress"].includes(booking.status)
            )
          );
          setError("");
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              "Unable to load your active service conversations."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isProvider]);

  const emptyAction = isProvider
    ? { to: "/provider/requests", label: "Find service requests" }
    : { to: "/professionals", label: "Find a professional" };

  return (
    <div className="message-center-page">
      <header className="message-center-header">
        <div>
          <span className="dashboard-eyebrow">
            {isProvider ? "PROVIDER WORKSPACE" : "CUSTOMER WORKSPACE"}
          </span>
          <h1>Messages</h1>
          <p>
            Continue conversations with the other person in your active
            service bookings.
          </p>
        </div>
        <span className="message-center-count">
          <MessageCircle size={16} aria-hidden="true" />
          {loading
            ? "Loading chats"
            : `${bookings.length} active ${bookings.length === 1 ? "chat" : "chats"}`}
        </span>
      </header>

      {error && (
        <div className="message-center-alert" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="message-center-state">
          <MessageCircle size={28} />
          <p>Loading your conversations...</p>
        </div>
      ) : error ? null : bookings.length === 0 ? (
        <div className="message-center-state">
          <span className="message-center-empty-icon">
            <MessageCircle size={26} />
          </span>
          <h2>No active conversations</h2>
          <p>
            Messages are available for confirmed and in-progress bookings.
            When you have an active service, its chat will appear here.
          </p>
          <Link to={emptyAction.to}>{emptyAction.label}</Link>
        </div>
      ) : (
        <section className="message-conversation-list" aria-label="Active conversations">
          {bookings.map((booking) => {
            const otherPerson = isProvider
              ? booking.customer
              : booking.provider;
            const title =
              booking.request?.title ||
              booking.jobTitle ||
              "Service conversation";
            const status =
              booking.status === "in-progress" ? "In progress" : "Upcoming";

            return (
              <Link
                className="message-conversation-card"
                key={booking._id}
                to={`/workspace/${booking._id}`}
              >
                <span className="message-conversation-icon">
                  <MessageCircle size={20} aria-hidden="true" />
                </span>
                <span className="message-conversation-copy">
                  <span className="message-conversation-heading">
                    <strong>{title}</strong>
                    <span className={`message-booking-status ${booking.status}`}>
                      {status}
                    </span>
                  </span>
                  <span className="message-conversation-meta">
                    <span><UserRound size={14} />{otherPerson?.name || "Service participant"}</span>
                    <span><CalendarDays size={14} />{formatDate(booking.startTime)}</span>
                  </span>
                </span>
                <ArrowUpRight
                  className="message-conversation-arrow"
                  size={19}
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </section>
      )}
    </div>
  );
}

export default MessageCenter;

import { BookAgain } from "../../components/customer/CustomerTools";
import { T } from "../../Language";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ReportProblemLink from "../complaints/ReportProblemLink";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  History,
  Inbox,
  MapPin,
  Star,
  Wallet,
  XCircle,
} from "lucide-react";

import { getMyHistory } from "../../services/historyService";
import { getImageLink } from "../../services/profileService";
import { useAuth } from "../../context/useAuth";
import "./serviceHistory.css";

const tabs = [
  { key: "ongoing", label: "Ongoing", icon: Clock3 },
  { key: "completed", label: "Completed", icon: CheckCircle2 },
  { key: "cancelled", label: "Cancelled", icon: XCircle },
];

const statusLabels = {
  confirmed: "Booked",
  "in-progress": "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

const formatDateTime = (date) => {
  if (!date) return "Not set";

  return new Date(date).toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const formatPrice = (price) => `৳${Number(price || 0).toLocaleString("en-BD")}`;

function ServiceHistory() {
  const { user } = useAuth();

  const [history, setHistory] = useState({
    ongoing: [],
    completed: [],
    cancelled: [],
  });
  const [counts, setCounts] = useState({
    ongoing: 0,
    completed: 0,
    cancelled: 0,
    total: 0,
  });
  const [activeTab, setActiveTab] = useState("ongoing");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadHistory = async () => {
      try {
        const data = await getMyHistory();
        setHistory(data.history);
        setCounts(data.counts);
      } catch (err) {
        setError(
          err.response?.data?.message || "Could not load your service history."
        );
      } finally {
        setLoading(false);
      }
    };

    loadHistory();
  }, []);

  const isProvider = user.role === "provider";
  const otherPartyLabel = isProvider ? "Customer" : "Professional";
  const bookings = history[activeTab];

  const paidTotal = [...history.ongoing, ...history.completed, ...history.cancelled]
    .filter((booking) => booking.paymentStatus === "paid")
    .reduce((sum, booking) => sum + (booking.paymentAmount ?? booking.agreedPrice ?? 0), 0);

  const stats = [
    { label: "Total", value: counts.total, icon: History, tone: "total" },
    { label: "Ongoing", value: counts.ongoing, icon: Clock3, tone: "ongoing" },
    {
      label: "Completed",
      value: counts.completed,
      icon: CheckCircle2,
      tone: "completed",
    },
    {
      label: "Recorded payments",
      value: formatPrice(paidTotal),
      icon: Wallet,
      tone: "money",
    },
  ];

  return (
    <div className="sh-page">
      <section className="sh-hero">
        <div className="sh-hero-text">
          <span className="sh-eyebrow">
            {isProvider ? "Professional dashboard" : "Customer dashboard"}
          </span>
          <h1><T>Service History</T></h1>
          <p>
            Every {isProvider ? "job you have taken" : "service you have booked"}
            , kept in one place for future reference.
          </p>
        </div>
        <div className="sh-hero-icon">
          <History size={40} />
        </div>
      </section>

      <section className="sh-stats">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div key={stat.label} className="sh-stat-card">
              <div className={`sh-stat-icon sh-tone-${stat.tone}`}>
                <Icon size={20} />
              </div>
              <div>
                <p>{stat.label}</p>
                <h3>{loading ? "–" : stat.value}</h3>
              </div>
            </div>
          );
        })}
      </section>

      <div className="sh-tabs">
        {tabs.map((tab) => {
          const Icon = tab.icon;

          return (
            <button
              key={tab.key}
              type="button"
              className={`sh-tab ${activeTab === tab.key ? "sh-tab-active" : ""}`}
              onClick={() => setActiveTab(tab.key)}
            >
              <Icon size={16} />
              {tab.label}
              <span className="sh-tab-count">{counts[tab.key]}</span>
            </button>
          );
        })}
      </div>

      {loading && <div className="sh-empty">Loading your history...</div>}

      {!loading && error && <div className="sh-empty sh-error">{error}</div>}

      {!loading && !error && bookings.length === 0 && (
        <div className="sh-empty">
          <Inbox size={36} />
          <h3>No {activeTab} <T>bookings</T></h3>
          <p>When you have {activeTab} bookings, they will show up here.</p>
        </div>
      )}

      {!loading && !error && bookings.length > 0 && (
        <div className="sh-list">
          {bookings.map((booking) => {
            const otherParty = isProvider ? booking.customer : booking.provider;
            const title = booking.jobTitle || booking.request?.title || "Service";
            const category =
              booking.jobCategory || booking.request?.category || "Service";
            const address =
              booking.serviceAddress || booking.request?.address || "Not set";

            return (
              <article
                key={booking._id}
                className={`sh-card sh-card-${booking.status}`}
              >
                <div className="sh-card-top">
                  <span className="sh-category">{category}</span>
                  <span className={`sh-status sh-status-${booking.status}`}>
                    {statusLabels[booking.status] || booking.status}
                  </span>
                </div>

                <h3 className="sh-title">{title}</h3>

                <div className="sh-person">
                  {otherParty?.profileImage ? (
                    <img
                      src={getImageLink(otherParty.profileImage)}
                      alt={otherParty.name}
                    />
                  ) : (
                    <div className="sh-avatar">
                      {otherParty?.name?.charAt(0).toUpperCase() || "?"}
                    </div>
                  )}
                  <div>
                    <small>{otherPartyLabel}</small>
                    <p>{otherParty?.name || "Unknown"}</p>
                    {otherParty?.phone && <small>{otherParty.phone}</small>}
                  </div>
                </div>

                <ul className="sh-details">
                  <li>
                    <CalendarDays size={16} />
                    {formatDateTime(booking.startTime)}
                  </li>
                  <li>
                    <Wallet size={16} />
                    <strong>{formatPrice(booking.agreedPrice)}</strong>
                  </li>
                  <li>
                    <MapPin size={16} />
                    {address}
                  </li>
                </ul>

                <div className="sh-note">
                  <strong>{booking.paymentMethod === "cash" ? "Cash payment: " : booking.paymentMethod === "card" || booking.stripeCheckoutSessionId || booking.stripePaymentAttemptId ? "Card payment: " : "Payment: "}</strong>
                  {booking.paymentStatus === "paid" ? "Paid" : booking.paymentStatus === "pending" ? "Pending" : "Unpaid"}
                  {booking.cashReceiptStatus === "not-received" && <p>Cash not received</p>}
                  {booking.paymentStatus === "paid" && (
                    <p>{formatPrice(booking.paymentAmount ?? booking.agreedPrice)} · {formatDateTime(booking.paymentPaidAt)}</p>
                  )}
                </div>

                {booking.status === "cancelled" &&
                  booking.cancellationReason && (
                    <div className="sh-note sh-note-cancelled">
                      <strong>Cancelled:</strong> {booking.cancellationReason}
                    </div>
                  )}

                {booking.status === "completed" && (
                  <div className="sh-note sh-note-review">
                    {booking.review ? (
                      <>
                        <div className="sh-stars">
                          {[1, 2, 3, 4, 5].map((number) => (
                            <Star
                              key={number}
                              size={16}
                              fill={
                                number <= booking.review.rating
                                  ? "#f59e0b"
                                  : "none"
                              }
                              color="#f59e0b"
                            />
                          ))}
                          <span>{booking.review.rating}/5</span>
                          {booking.review.sentiment && (
                            <span
                              className={`sh-sentiment sh-sentiment-${booking.review.sentiment}`}
                            >
                              {booking.review.sentiment}
                            </span>
                          )}
                        </div>
                        {booking.review.comment && (
                          <p>"{booking.review.comment}"</p>
                        )}
                      </>
                    ) : (
                      <p>No review yet.</p>
                    )}
                  </div>
                )}

                {!isProvider && booking.status === "completed" && <BookAgain booking={booking} />}
              <ReportProblemLink bookingId={booking._id} />
                <Link
                  className="sh-link"
                  to={`/${user.role}/bookings/${booking._id}`}
                >
                  <T>View details</T> <ArrowRight size={16} />
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ServiceHistory;

import { useEffect, useState } from "react";
import {
  CalendarDays,
  LifeBuoy,
  MessageSquareWarning,
  Send,
  ShieldAlert,
} from "lucide-react";

import {
  createComplaint,
  getMyComplaints,
} from "../../services/complaintService";
import { getMyHistory } from "../../services/historyService";
import { useAuth } from "../../context/useAuth";
import {
  categoryLabels,
  formatDate,
  getStatusIcon,
  statusLabels,
} from "./complaintHelpers";
import "./complaints.css";

const emptyForm = {
  bookingId: "",
  category: "service",
  subject: "",
  description: "",
};

function MyComplaints() {
  const { user } = useAuth();

  const [complaints, setComplaints] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [bookings, setBookings] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadComplaints = async (page = 1, append = false) => {
    if (append) setLoadingMore(true);
    try {
      const data = await getMyComplaints({ page, limit: 20 });
      setComplaints((current) =>
        append ? [...current, ...data.complaints] : data.complaints
      );
      setPagination({
        page: data.page,
        total: data.total,
        totalPages: data.totalPages,
      });
    } catch (loadError) {
      setError(
        loadError.response?.data?.message || "Could not load complaints."
      );
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const loadPage = async () => {
      try {
        await loadComplaints();
        const historyData = await getMyHistory();
        setBookings([
          ...historyData.history.ongoing,
          ...historyData.history.completed,
          ...historyData.history.cancelled,
        ]);
      } catch (err) {
        setError(err.response?.data?.message || "Could not load complaints.");
      } finally {
        setLoading(false);
      }
    };

    loadPage();
  }, []);

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.subject.trim() || !form.description.trim()) {
      setError("Please write a subject and a description.");
      return;
    }

    try {
      setSubmitting(true);
      await createComplaint(form);
      setSuccess(
        "Your complaint was submitted with a 24-hour resolution target."
      );
      setForm(emptyForm);
      await loadComplaints();
    } catch (err) {
      setError(err.response?.data?.message || "Could not submit complaint.");
    } finally {
      setSubmitting(false);
    }
  };

  const otherPartyName = (booking) =>
    user.role === "provider" ? booking.customer?.name : booking.provider?.name;

  return (
    <div className="cp-page">
      <section className="cp-hero">
        <div>
          <span className="cp-eyebrow">Help & Support</span>
          <h1>Complaints</h1>
          <p>
            Had a problem with a service, a cancellation or someone's behaviour?
            Tell us and track the case timeline and 24-hour resolution target.
          </p>
        </div>
        <div className="cp-hero-stats">
          <div>
            <strong>{pagination.total}</strong>
            <span>Total complaints</span>
          </div>
        </div>
      </section>

      <div className="cp-layout">
        <form className="cp-form-card" onSubmit={handleSubmit}>
          <div className="cp-card-title">
            <MessageSquareWarning size={20} />
            <h2>File a complaint</h2>
          </div>

          <label>
            Related booking (optional)
            <select
              name="bookingId"
              value={form.bookingId}
              onChange={handleChange}
            >
              <option value="">Not about a specific booking</option>
              {bookings.map((booking) => (
                <option key={booking._id} value={booking._id}>
                  {booking.jobTitle || booking.request?.title || "Service"} with{" "}
                  {otherPartyName(booking) || "Unknown"} ({booking.status})
                </option>
              ))}
            </select>
          </label>

          <label>
            Type of complaint
            <select name="category" value={form.category} onChange={handleChange}>
              {Object.entries(categoryLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label>
            Subject
            <input
              name="subject"
              value={form.subject}
              onChange={handleChange}
              maxLength={120}
              placeholder="Short summary of the problem"
            />
          </label>

          <label>
            Description
            <textarea
              name="description"
              value={form.description}
              onChange={handleChange}
              maxLength={2000}
              rows={5}
              placeholder="What happened? Include dates and details."
            />
          </label>

          {error && <p className="cp-alert cp-alert-error">{error}</p>}
          {success && <p className="cp-alert cp-alert-success">{success}</p>}

          <button type="submit" className="cp-button" disabled={submitting}>
            <Send size={16} />
            {submitting ? "Submitting..." : "Submit complaint"}
          </button>
        </form>

        <section className="cp-list-section">
          <div className="cp-card-title">
            <LifeBuoy size={20} />
            <h2>Complaint cases</h2>
          </div>

          {loading && <div className="cp-empty">Loading...</div>}

          {!loading && complaints.length === 0 && (
            <div className="cp-empty">
              <ShieldAlert size={34} />
              <p>You haven't filed any complaints.</p>
            </div>
          )}

          <div className="cp-list">
            {complaints.map((complaint) => (
              <ComplaintCard key={complaint._id} complaint={complaint} />
            ))}
          </div>
          {pagination.page < pagination.totalPages && (
            <button
              type="button"
              className="cp-button"
              onClick={() => loadComplaints(pagination.page + 1, true)}
              disabled={loadingMore}
            >
              {loadingMore ? "Loading..." : "Load more complaints"}
            </button>
          )}
        </section>
      </div>
    </div>
  );
}

function ComplaintCard({ complaint }) {
  return (
    <article className={`cp-card cp-card-${complaint.status}`}>
      <div className="cp-card-top">
        <span className="cp-chip">{categoryLabels[complaint.category]}</span>
        <span className={`cp-status cp-status-${complaint.status}`}>
          {getStatusIcon(complaint.status)}
          {statusLabels[complaint.status]}
        </span>
      </div>

      <h3>{complaint.subject}</h3>
      <p className="cp-description">{complaint.description}</p>

      <div className="cp-meta">
        <span>
          <CalendarDays size={14} />
          {formatDate(complaint.createdAt)}
        </span>
        {complaint.booking && (
          <span>Booking: {complaint.booking.jobTitle || "Service"}</span>
        )}
        {complaint.againstUser && (
          <span>About: {complaint.againstUser.name}</span>
        )}
          {complaint.sla?.status && (
            <span>
              Resolution SLA: {complaint.sla.status.replace("_", " ")}
              {complaint.sla.dueAt
                ? ` · due ${new Date(complaint.sla.dueAt).toLocaleString()}`
                : ""}
            </span>
          )}
      </div>

      {complaint.adminNote && (
        <div className="cp-admin-note">
          <strong>Admin response:</strong> {complaint.adminNote}
        </div>
      )}
      {complaint.resolutionOutcome && (
        <div className="cp-admin-note">
          <strong>Resolution outcome:</strong> {complaint.resolutionOutcome}
        </div>
      )}
      {complaint.timeline?.length > 0 && (
        <ol className="cp-timeline" aria-label="Complaint timeline">
          {complaint.timeline.map((entry, index) => (
            <li key={`${entry.createdAt}-${index}`}>
              <strong>{statusLabels[entry.status] || entry.status}</strong>
              <span>
                {entry.actorId?.name || entry.actorRole} ·{" "}
                {formatDate(entry.createdAt)}
              </span>
              {entry.note && <p>{entry.note}</p>}
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

export default MyComplaints;

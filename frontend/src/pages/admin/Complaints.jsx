import { useEffect, useState } from "react";
import { CalendarDays, Inbox, RefreshCw, Save, ShieldAlert } from "lucide-react";

import {
  getAllComplaints,
  updateComplaintStatus,
} from "../../services/complaintService";
import {
  categoryLabels,
  formatDate,
  getStatusIcon,
  statusLabels,
} from "../complaints/complaintHelpers";
import "../complaints/complaints.css";

const filters = ["", "open", "in-review", "resolved", "rejected"];

function AdminComplaints() {
  const [complaints, setComplaints] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState("");

  const loadComplaints = async (filter) => {
    try {
      const data = await getAllComplaints(filter);
      setComplaints(data.complaints);

      const newDrafts = {};
      data.complaints.forEach((complaint) => {
        newDrafts[complaint._id] = {
          status: complaint.status,
          adminNote: complaint.adminNote || "",
        };
      });
      setDrafts(newDrafts);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not load complaints.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const loadOnFilterChange = async () => {
      await loadComplaints(statusFilter);
    };

    loadOnFilterChange();
  }, [statusFilter]);

  const changeFilter = (filter) => {
    setLoading(true);
    setStatusFilter(filter);
  };

  const updateDraft = (complaintId, field, value) => {
    setDrafts({
      ...drafts,
      [complaintId]: { ...drafts[complaintId], [field]: value },
    });
  };

  const handleSave = async (complaintId) => {
    try {
      setSavingId(complaintId);
      setError("");
      await updateComplaintStatus(complaintId, drafts[complaintId]);
      await loadComplaints(statusFilter);
    } catch (err) {
      setError(err.response?.data?.message || "Could not update complaint.");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="cp-page">
      <section className="cp-hero">
        <div>
          <span className="cp-eyebrow">Admin panel</span>
          <h1>Complaint Management</h1>
          <p>Review complaints from customers and professionals and update their status.</p>
        </div>
        <button type="button" className="cp-refresh" onClick={() => loadComplaints(statusFilter)}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </section>

      <div className="cp-filters">
        {filters.map((filter) => (
          <button
            key={filter || "all"}
            type="button"
            className={`cp-filter ${statusFilter === filter ? "cp-filter-active" : ""}`}
            onClick={() => changeFilter(filter)}
          >
            {filter ? statusLabels[filter] : "All"}
          </button>
        ))}
      </div>

      {error && <p className="cp-alert cp-alert-error">{error}</p>}

      {loading && <div className="cp-empty">Loading complaints...</div>}

      {!loading && complaints.length === 0 && (
        <div className="cp-empty">
          <Inbox size={34} />
          <p>No complaints here.</p>
        </div>
      )}

      <div className="cp-admin-list">
        {!loading &&
          complaints.map((complaint) => (
            <article
              key={complaint._id}
              className={`cp-card cp-card-${complaint.status}`}
            >
              <div className="cp-card-top">
                <span className="cp-chip">
                  {categoryLabels[complaint.category]}
                </span>
                <span className={`cp-status cp-status-${complaint.status}`}>
                  {getStatusIcon(complaint.status)}
                  {statusLabels[complaint.status]}
                </span>
              </div>

              <h3>{complaint.subject}</h3>
              <p className="cp-description">{complaint.description}</p>

              <div className="cp-people">
                <div>
                  <small>Filed by ({complaint.complainantRole})</small>
                  <p>{complaint.complainant?.name || "Unknown"}</p>
                  <small>
                    {complaint.complainant?.email}
                    {complaint.complainant?.phone
                      ? ` · ${complaint.complainant.phone}`
                      : ""}
                  </small>
                </div>
                {complaint.againstUser && (
                  <div>
                    <small>About ({complaint.againstUser.role})</small>
                    <p>{complaint.againstUser.name}</p>
                    <small>{complaint.againstUser.email}</small>
                  </div>
                )}
              </div>

              <div className="cp-meta">
                <span>
                  <CalendarDays size={14} />
                  {formatDate(complaint.createdAt)}
                </span>
                {complaint.booking && (
                  <span>
                    Booking: {complaint.booking.jobTitle || "Service"} (
                    {complaint.booking.status})
                  </span>
                )}
                {complaint.handledBy && (
                  <span>
                    <ShieldAlert size={14} />
                    Handled by {complaint.handledBy.name}
                  </span>
                )}
              </div>

              <div className="cp-admin-actions">
                <select
                  value={drafts[complaint._id]?.status || complaint.status}
                  onChange={(event) =>
                    updateDraft(complaint._id, "status", event.target.value)
                  }
                >
                  {Object.entries(statusLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Note to the user (optional)"
                  value={drafts[complaint._id]?.adminNote || ""}
                  onChange={(event) =>
                    updateDraft(complaint._id, "adminNote", event.target.value)
                  }
                />
                <button
                  type="button"
                  className="cp-button"
                  disabled={savingId === complaint._id}
                  onClick={() => handleSave(complaint._id)}
                >
                  <Save size={16} />
                  {savingId === complaint._id ? "Saving..." : "Save"}
                </button>
              </div>
            </article>
          ))}
      </div>
    </div>
  );
}

export default AdminComplaints;

import { Link, useLocation, useSearchParams } from "react-router-dom";
import { T } from "../../Language";
import { useCallback, useEffect, useState } from "react";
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
import { useAuth } from "../../context/useAuth";
import "../complaints/complaints.css";

const filters = ["", "open", "in-review", "resolved", "rejected"];

function AdminComplaints() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const disputes = useLocation().pathname === "/admin/disputes";
  const complaintId = params.get("complaintId");
  const currentAdminId = user.id || user._id;
  const [complaints, setComplaints] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [statusFilter, setStatusFilter] = useState("");
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState("");

  const loadComplaints = useCallback(async (filter, page = 1, append = false) => {
    try {
      if (append) setLoadingMore(true);
      const data = await getAllComplaints(complaintId ? "" : filter, { page, limit: 20, complaintId, disputes });
      setComplaints((current) =>
        append ? [...current, ...data.complaints] : data.complaints
      );
      setPagination({
        page: data.page,
        total: data.total,
        totalPages: data.totalPages,
      });

      const newDrafts = {};
      data.complaints.forEach((complaint) => {
        newDrafts[complaint._id] = {
          status: complaint.status,
          adminNote: complaint.adminNote || "",
          assignedTo: complaint.assignedTo?._id || "",
          resolutionOutcome: complaint.resolutionOutcome || "",
        };
      });
      setDrafts((current) => ({ ...(append ? current : {}), ...newDrafts }));
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not load complaints.");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [complaintId,disputes]);

  useEffect(() => {
    const loadOnFilterChange = async () => {
      await loadComplaints(statusFilter);
    };

    loadOnFilterChange();
  }, [loadComplaints, statusFilter]);

  const changeFilter = (filter) => {
    setLoading(true);
    setStatusFilter(filter);
  };

  const updateDraft = (complaintId, field, value) => {
    setDrafts((current) => ({
      ...current,
      [complaintId]: { ...current[complaintId], [field]: value },
    }));
  };

  const handleSave = async (complaintId) => {
    const draft = drafts[complaintId];
    if (
      ["resolved", "rejected"].includes(draft?.status) &&
      !draft.resolutionOutcome?.trim()
    ) {
      setError("Add a resolution outcome before closing this complaint.");
      return;
    }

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
          <h1><T>{disputes ? "Dispute Center" : "Complaint Management"}</T></h1>
          <p>
            Review cases against a 24-hour resolution target, assign an admin,
            and record the outcome.
          </p>
        </div>
        <button type="button" className="cp-refresh" onClick={() => loadComplaints(statusFilter)}>
          <RefreshCw size={16} />
          <T>Refresh</T>
        </button>
      </section>

      <div className="cp-filters">
        {complaintId ? <button className="cp-filter" onClick={() => { setStatusFilter(""); setParams({}); }}>All cases</button> : filters.map((filter) => (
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
              {!complaint.booking && <p className="cp-description">{complaint.description}</p>}

              {complaint.booking && <section className="feature-box">
                <Link to={"/admin/jobs/"+complaint.booking._id}>Review booking, payments and photos →</Link>
                <div className="feature-grid">
                  {["customer","provider"].map(role=><div key={role}>
                    <strong><T>{role}</T></strong>
                    {complaint.complainantRole===role && <p>{complaint.description}</p>}
                    {(complaint.statements || []).filter(s=>s.role===role).map(s=>
                      <p key={s._id}><small>{formatDate(s.createdAt)}</small><br/>{s.text}</p>)}
                    {complaint.complainantRole!==role && !complaint.statements?.some(s=>s.role===role) && <p>No response yet.</p>}
                  </div>)}
                </div>
              </section>}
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
                <span>
                  SLA: {complaint.sla?.status?.replace("_", " ") || "not tracked"}
                  {complaint.sla?.dueAt
                    ? ` · due ${new Date(complaint.sla.dueAt).toLocaleString()}`
                    : ""}
                </span>
                <span>
                  Assigned to: {complaint.assignedTo?.name || "Unassigned"}
                </span>
              </div>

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
                <select
                  aria-label="Complaint assignee"
                  value={drafts[complaint._id]?.assignedTo || ""}
                  onChange={(event) =>
                    updateDraft(complaint._id, "assignedTo", event.target.value)
                  }
                >
                  <option value="">Unassigned</option>
                  {complaint.assignedTo?._id &&
                    complaint.assignedTo._id !== currentAdminId && (
                      <option value={complaint.assignedTo._id}>
                        {complaint.assignedTo.name} (current)
                      </option>
                    )}
                  <option value={currentAdminId}>Assign to me</option>
                </select>
                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Timeline note (optional)"
                  value={drafts[complaint._id]?.adminNote || ""}
                  onChange={(event) =>
                    updateDraft(complaint._id, "adminNote", event.target.value)
                  }
                />
                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Resolution outcome (required to close)"
                  value={drafts[complaint._id]?.resolutionOutcome || ""}
                  onChange={(event) =>
                    updateDraft(
                      complaint._id,
                      "resolutionOutcome",
                      event.target.value
                    )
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
      {!loading && pagination.page < pagination.totalPages && (
        <button
          type="button"
          className="cp-button"
          onClick={() =>
            loadComplaints(statusFilter, pagination.page + 1, true)
          }
          disabled={loadingMore}
        >
          {loadingMore ? "Loading..." : "Load more complaints"}
        </button>
      )}
    </div>
  );
}

export default AdminComplaints;

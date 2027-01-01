import { Link, useLocation, useSearchParams } from "react-router-dom";
import { T } from "../../Language";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, FileSearch, Inbox, RefreshCw, Save, ShieldAlert } from "lucide-react";

import {
  getAllComplaints,
  enforceComplaint,
  updateComplaintStatus,
} from "../../services/complaintService";
import {
  categoryLabels,
  formatDate,
  getStatusIcon,
  statusLabels,
  verdictLabels,
  enforcementLabels,
} from "../complaints/complaintHelpers";
import { useAuth } from "../../context/useAuth";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import { refreshWorkspaceState, subscribeToWorkspaceState } from "../../utils/workspaceState";
import { CaseThread, EvidenceDrawer } from "../complaints/CaseTools";
import "../complaints/complaints.css";

const filters = ["", "open", "in-review", "resolved", "rejected"];

function AdminComplaints() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const disputes = useLocation().pathname === "/admin/disputes";
  const complaintId = params.get("complaintId") || params.get("case");
  const socket = useRealtimeSocket();
  const currentAdminId = user.id || user._id;
  const [complaints, setComplaints] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [statusFilter, setStatusFilter] = useState("");
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [evidenceCase, setEvidenceCase] = useState(null);
  const [enforcement, setEnforcement] = useState({});
  const [statusCounts, setStatusCounts] = useState({});
  const requestVersion = useRef(0);
  const dirtyDrafts = useRef(new Set());
  const visibleCases = useRef(new Set());

  const loadComplaints = useCallback(async (filter, page = 1, append = false, preserve = false) => {
    const version = ++requestVersion.current;
    try {
      if (append) setLoadingMore(true);
      const data = await getAllComplaints(complaintId ? "" : filter, { page, limit: 20, complaintId, disputes });
      if (version !== requestVersion.current) return;
      setComplaints((current) => {
        if (append) return [...current, ...data.complaints.filter((item) => !current.some((entry) => entry._id === item._id))];
        if (!preserve) return data.complaints;
        const byId = new Map(current.map((item) => [item._id, item]));
        for (const item of data.complaints) byId.set(item._id, item);
        return [...byId.values()].filter((item) => !filter || item.status === filter);
      });
      setPagination((current) => ({
        page: preserve ? Math.max(current.page, data.page) : data.page,
        total: data.total,
        totalPages: data.totalPages,
      }));
      if (data.statusCounts) setStatusCounts(data.statusCounts);

      const newDrafts = {};
      data.complaints.forEach((complaint) => {
        newDrafts[complaint._id] = {
          status: complaint.status,
          adminNote: complaint.adminNote || "",
          assignedTo: complaint.assignedTo?._id || "",
          resolutionOutcome: complaint.resolutionOutcome || "",
          verdict: complaint.verdict || "",
        };
      });
      setDrafts((current) => ({ ...(preserve ? current : {}), ...newDrafts, ...Object.fromEntries(Object.entries(current).filter(([id]) => dirtyDrafts.current.has(id))) }));
      setError("");
    } catch (err) {
      if (version === requestVersion.current) setError(err.response?.data?.message || "Could not load complaints.");
    } finally {
      if (version === requestVersion.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [complaintId,disputes]);

  useEffect(() => {
    visibleCases.current = new Set(complaints.map((complaint) => complaint._id));
  }, [complaints]);

  useEffect(() => {
    const loadOnFilterChange = async () => {
      await loadComplaints(statusFilter);
    };

    loadOnFilterChange();
  }, [loadComplaints, statusFilter]);

  const addMessage = useCallback((id, message) => {
    setComplaints((current) => current.map((complaint) => complaint._id === id &&
      !complaint.messages?.some((entry) => entry._id === message._id)
      ? { ...complaint, messages: [...(complaint.messages || []), message] } : complaint));
  }, []);

  useEffect(() => {
    let active = true;
    const changed = (payload) => {
      loadComplaints(statusFilter, 1, false, true);
      const id = payload?.complaintId;
      if (id && (id === complaintId || visibleCases.current.has(id))) {
        getAllComplaints("", { complaintId: id }).then((data) => {
          if (!active) return;
          const item = data.complaints?.[0];
          if (!item) return;
          setComplaints((current) => current.map((entry) => entry._id === id ? item : entry).filter((entry) => !statusFilter || entry.status === statusFilter));
          if (!dirtyDrafts.current.has(id)) setDrafts((current) => ({ ...current, [id]: { status: item.status, assignedTo: item.assignedTo?._id || "", adminNote: item.adminNote || "", resolutionOutcome: item.resolutionOutcome || "", verdict: item.verdict || "" } }));
        }).catch((err) => { if (active) setError(err.response?.data?.message || "Could not refresh this complaint."); });
      }
    };
    const message = (payload) => {
      if (payload?.message) addMessage(payload.complaintId, payload.message);
      refreshWorkspaceState();
    };
    const unsubscribe = subscribeToWorkspaceState(changed);
    socket?.on("complaint:updated", changed);
    socket?.on("complaint:message", message);
    return () => { active = false; unsubscribe(); socket?.off("complaint:updated", changed); socket?.off("complaint:message", message); };
  }, [addMessage, loadComplaints, socket, statusFilter, complaintId]);

  useEffect(() => {
    if (!feedback) return undefined;
    const timer = setTimeout(() => setFeedback(""), 4500);
    return () => clearTimeout(timer);
  }, [feedback]);

  useEffect(() => {
    const caseId = params.get("case");
    if (caseId && complaints.some((complaint) => complaint._id === caseId)) document.getElementById(`complaint-${caseId}`)?.scrollIntoView({ block: "start" });
  }, [complaints, params]);

  const changeFilter = (filter) => {
    setLoading(true);
    setStatusFilter(filter);
  };

  const updateDraft = (complaintId, field, value) => {
    dirtyDrafts.current.add(complaintId);
    setDrafts((current) => ({
      ...current,
      [complaintId]: { ...current[complaintId], [field]: value },
    }));
  };

  const handleSave = async (complaintId) => {
    const draft = drafts[complaintId];
    if (
      ["resolved", "rejected"].includes(draft?.status) &&
      !draft.resolutionOutcome?.trim() && !draft.verdict
    ) {
      setError("Add a resolution outcome before closing this complaint.");
      return;
    }

    try {
      setSavingId(complaintId);
      setError("");
      const data = await updateComplaintStatus(complaintId, drafts[complaintId]);
      dirtyDrafts.current.delete(complaintId);
      setStatusCounts((current) => {
        const previous = complaints.find((item) => item._id === complaintId)?.status;
        if (!previous || previous === data.complaint.status) return current;
        return { ...current, [previous]: Math.max(0, (current[previous] || 0) - 1), [data.complaint.status]: (current[data.complaint.status] || 0) + 1 };
      });
      setComplaints((current) => current.map((item) => item._id === complaintId ? { ...item, ...data.complaint } : item));
      setDrafts((current) => ({ ...current, [complaintId]: { status: data.complaint.status, assignedTo: data.complaint.assignedTo?._id || "", adminNote: data.complaint.adminNote || "", resolutionOutcome: data.complaint.resolutionOutcome || "", verdict: data.complaint.verdict || "" } }));
      setFeedback("Verdict and case status saved.");
      refreshWorkspaceState();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update complaint.");
    } finally {
      setSavingId(null);
    }
  };

  const enforce = async (complaint, action) => {
    const settings = enforcement[complaint._id] || {};
    const target = settings.userId || complaint.againstUser?._id || complaint.complainant?._id;
    if (!target || !settings.reason?.trim()) { setError("Choose a participant and provide an enforcement reason."); return; }
    try {
      setSavingId(complaint._id);
      const data = await enforceComplaint(complaint._id, { action, userId: target, reason: settings.reason });
      setFeedback(data.message);
      setError("");
      setComplaints((current) => current.map((item) => {
        if (item._id !== complaint._id) return item;
        const updateUser = (participant) => participant?._id === target ? { ...participant, isActive: data.user.isActive, warningCount: data.user.warningCount ?? participant.warningCount } : participant;
        return { ...item, complainant: updateUser(item.complainant), againstUser: updateUser(item.againstUser),
          enforcements: [...(item.enforcements || []).filter((entry) => entry._id !== data.enforcement._id), data.enforcement] };
      }));
      setEnforcement((current) => ({ ...current, [complaint._id]: { ...settings, reason: "" } }));
      refreshWorkspaceState();
    } catch (err) { setError(err.response?.data?.message || "Could not apply enforcement."); }
    finally { setSavingId(null); }
  };

  return (
    <div className="cp-page">
      <section className="cp-hero">
        <div>
          <span className="cp-eyebrow">Admin panel</span>
          <h1><T>{disputes ? "Dispute Center" : "Complaint Management"}</T></h1>
          <p>
            Triage cases by priority, review immutable evidence, mediate privately,
            and record official verdicts.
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
            {filter ? statusLabels[filter] : "All"} {statusCounts[filter] !== undefined || filter === "" ? `(${filter ? statusCounts[filter] : Object.values(statusCounts).reduce((sum, count) => sum + count, 0)})` : ""}
          </button>
        ))}
      </div>

      {error && <p className="cp-alert cp-alert-error">{error}</p>}
      {feedback && <p className="cp-alert cp-alert-success" role="status">{feedback}</p>}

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
              id={`complaint-${complaint._id}`}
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
                <span className={`cp-priority cp-priority-${complaint.priority?.toLowerCase() || "standard"}`}>{complaint.priority || "STANDARD"}</span>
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
              <div className="cp-case-actions">
                <button type="button" className="cp-button" onClick={() => setEvidenceCase(complaint)}><FileSearch size={16} />View evidence snapshot</button>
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
                  onChange={(event) => {
                    updateDraft(complaint._id, "status", event.target.value);
                    if (["open", "in-review"].includes(event.target.value)) updateDraft(complaint._id, "verdict", null);
                  }}
                >
                  {Object.entries(statusLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <label>Official verdict
                  <select value={drafts[complaint._id]?.verdict || ""} onChange={(event) => {
                    const verdict = event.target.value;
                    updateDraft(complaint._id, "verdict", verdict || null);
                    if (verdict) updateDraft(complaint._id, "status", verdict === "dismissed" ? "rejected" : "resolved");
                  }}>
                    <option value="">Select verdict</option>
                    {Object.entries(verdictLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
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
              <div className="cp-enforcement">
                <strong>Enforcement</strong>
                <select aria-label="Enforcement participant" value={enforcement[complaint._id]?.userId || complaint.againstUser?._id || complaint.complainant?._id || ""} onChange={(event) => setEnforcement((current) => ({ ...current, [complaint._id]: { ...current[complaint._id], userId: event.target.value } }))}>
                  {complaint.complainant && <option value={complaint.complainant._id}>{complaint.complainant.name} (Complainant{complaint.complainant.isActive === false ? " · Suspended" : ""})</option>}
                  {complaint.againstUser && <option value={complaint.againstUser._id}>{complaint.againstUser.name} (Reported user{complaint.againstUser.isActive === false ? " · Suspended" : ""})</option>}
                </select>
                <input aria-label="Enforcement reason" placeholder="Reason for warning, suspension or lifting it" maxLength={1000} value={enforcement[complaint._id]?.reason || ""} onChange={(event) => setEnforcement((current) => ({ ...current, [complaint._id]: { ...current[complaint._id], reason: event.target.value } }))} />
                <button type="button" className="cp-button" disabled={savingId === complaint._id} onClick={() => enforce(complaint, "warn")}>Issue formal warning</button>
                {(() => {
                  const target = enforcement[complaint._id]?.userId || complaint.againstUser?._id || complaint.complainant?._id;
                  const participant = [complaint.complainant, complaint.againstUser].find((item) => item?._id === target);
                  return participant?.isActive === false
                    ? <button type="button" className="cp-button" disabled={savingId === complaint._id} onClick={() => enforce(complaint, "lift")}>Lift suspension</button>
                    : <button type="button" className="cp-button cp-danger" disabled={savingId === complaint._id} onClick={() => enforce(complaint, "suspend")}>Suspend account</button>;
                })()}
              </div>
              {complaint.enforcements?.length > 0 && <div className="cp-enforcement-history" aria-live="polite">
                <strong>Enforcement history</strong>
                {complaint.enforcements.map((entry) => {
                  const target = [complaint.complainant, complaint.againstUser].find((item) => item?._id === (entry.target?._id || entry.target));
                  return <p key={entry._id || entry.createdAt}><strong>{target?.name || "Participant"} · {enforcementLabels[entry.type] || entry.type}</strong><br />{entry.reason} <small>· {formatDate(entry.createdAt)}</small></p>;
                })}
              </div>}
              <CaseThread complaint={complaint} admin onMessage={addMessage} onFeedback={setFeedback} />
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
      {evidenceCase && <EvidenceDrawer complaint={evidenceCase} onClose={() => setEvidenceCase(null)} />}
    </div>
  );
}

export default AdminComplaints;

import api from "../../services/api";
import { T } from "../../Language";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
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
  getMyComplaint,
} from "../../services/complaintService";
import { getComplaintBookings } from "../../services/historyService";
import BookingSelector from "./BookingSelector";
import { useAuth } from "../../context/useAuth";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import { subscribeToWorkspaceState } from "../../utils/workspaceState";
import { CaseThread, EvidenceButton } from "./CaseTools";
import {
  categoryLabels,
  formatDate,
  getStatusIcon,
  statusLabels,
  priorityHours,
  enforcementLabels,
} from "./complaintHelpers";
import "./complaints.css";

const emptyForm = {
  category: "service",
  subject: "",
  description: "",
};

const pageSize = 20;

function MyComplaints() {
  const { user, refreshWorkspaceState } = useAuth();

  const socket = useRealtimeSocket();
  const [cases, setCases] = useState({ items: [], page: 1, total: 0 });
  const { items: complaints, page, total } = cases;
  const [listError, setListError] = useState("");
  const [bookings, setBookings] = useState(null);
  const [bookingError, setBookingError] = useState("");
  const [params, setParams] = useSearchParams();
  const bookingId = params.get("bookingId") || "";
  const caseId = params.get("case");
  const selectedBooking = bookings?.find((item) => item._id === bookingId);
  const selectBooking = (id) => {
    const next = new URLSearchParams(params);
    if (id) next.set("bookingId", id);
    else next.delete("bookingId");
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const [form, setForm] = useState(() => bookingId && params.get("warranty") === "1"
    ? { ...emptyForm, subject: "Warranty support request" } : emptyForm);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLock = useRef(false);
  const feedback = useRef(null);
  const [error, setError] = useState("");
  const [submittedId, setSubmittedId] = useState("");
  const visibleCases = useRef(new Set());
  const listRequestVersion = useRef(0);
  const mergeComplaint = useCallback((complaint) => {
    if (!complaint?._id) return;
    setCases((current) => {
      const exists = current.items.some((item) => item._id === complaint._id);
      return {
        ...current,
        items: exists ? current.items.map((item) => item._id === complaint._id ? { ...item, ...complaint } : item) : [complaint, ...current.items],
        total: Math.max(current.total, current.items.length + (exists ? 0 : 1)),
      };
    });
  }, []);

  useEffect(() => {
    visibleCases.current = new Set(complaints.map((complaint) => complaint._id));
  }, [complaints]);

  useEffect(() => {
    if (submittedId || error) feedback.current?.scrollIntoView({ block: "nearest" });
  }, [submittedId, error]);

  const [files,setFiles] = useState([]);
  const [statusCounts,setStatusCounts] = useState({});
  const loadComplaints = useCallback(async (page = 1, isActive = () => true) => {
    const version = ++listRequestVersion.current;
    const append = page > 1;
    if (append) setLoadingMore(true);
    try {
      const data = await getMyComplaints({ page, limit: pageSize });
      if (!isActive() || version !== listRequestVersion.current) return;
      if (data.statusCounts) setStatusCounts(data.statusCounts);
      setCases((current) => {
        // A POST can finish before the initial GET, or shift a page boundary.
        const byId = new Map(current.items.map((item) => [item._id, item]));
        for (const item of data.complaints) byId.set(item._id, item);
        const items = [...byId.values()];
        const localOnly = append ? 0 : items.length - data.complaints.length;
        return {
          items,
          page: append ? data.page : Math.max(current.page, data.page),
          total: Math.max(current.total, data.total + localOnly, items.length),
        };
      });
      setListError("");
    } catch (loadError) {
      if (!isActive() || version !== listRequestVersion.current) return;
      setListError(
        loadError.response?.data?.message || "Could not load complaints."
      );
    } finally {
      if (isActive() && version === listRequestVersion.current) setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    if (caseId && complaints.some((complaint) => complaint._id === caseId)) document.getElementById(`complaint-${caseId}`)?.scrollIntoView({ block: "start" });
  }, [complaints, caseId]);

  useEffect(() => {
    if (!caseId) return undefined;
    let active = true;
    getMyComplaint(caseId).then((data) => { if (active) mergeComplaint(data.complaint); })
      .catch((err) => { if (active) setListError(err.response?.data?.message || "Could not load this complaint."); });
    return () => { active = false; };
  }, [caseId, mergeComplaint]);

  useEffect(() => {
    let active = true;
    const loadPage = async () => {
      const history = getComplaintBookings();
      const complaints = loadComplaints(1, () => active).finally(() => { if (active) setLoading(false); });
      try {
        const items = await history;
        if (active) setBookings(items);
      } catch {
        if (active) setBookingError("Could not load bookings. Refresh the page to retry.");
      }
      await complaints;
    };
    loadPage();
    return () => { active = false; };
  }, [loadComplaints]);

  useEffect(()=>{
    let active = true;
    const refreshCase = (payload) => {
      const id = payload?.complaintId;
      if (id && (id === caseId || visibleCases.current.has(id))) {
        getMyComplaint(id).then((data) => { if (active) mergeComplaint(data.complaint); })
          .catch((err) => { if (active) setListError(err.response?.data?.message || "Could not refresh this complaint."); });
      }
      loadComplaints(1,()=>active);
    };
    const unsubscribe = subscribeToWorkspaceState(refreshCase);
    socket?.on("complaint:message",refreshCase);
    socket?.on("complaint:updated",refreshCase);
    return ()=>{active=false; unsubscribe(); socket?.off("complaint:message",refreshCase); socket?.off("complaint:updated",refreshCase);};
  },[socket,loadComplaints,caseId,mergeComplaint]);

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitLock.current || (bookingId && !selectedBooking)) return;
    setError("");
    setSubmittedId("");

    if (!form.subject.trim() || !form.description.trim()) {
      setError("Please write a subject and a description.");
      return;
    }

    submitLock.current = true;
    setIsSubmitting(true);
    try {
      const fields = { ...form, bookingId };
      const payload = files.length ? new FormData() : fields;
      if (files.length) {
        Object.entries(fields).forEach(([key,value])=>payload.append(key,value));
        files.forEach(file=>payload.append("evidence",file));
      }
      const { complaint } = await createComplaint(payload);
      setFiles([]);
      setStatusCounts(counts=>({...counts, open:(counts.open || 0)+1}));
      const counterpart = user.role === "provider" ? selectedBooking?.customer : selectedBooking?.provider;
      const created = {
        ...complaint,
        booking: selectedBooking || complaint.booking,
        againstUser: counterpart || complaint.againstUser,
      };
      setCases((current) => {
        const others = current.items.filter((item) => item._id !== created._id);
        return {
          ...current,
          items: [created, ...others],
          total: current.total + (others.length === current.items.length ? 1 : 0),
        };
      });
      setSubmittedId(created._id);
      setForm(emptyForm);
      if (bookingId) selectBooking("");
      refreshWorkspaceState();
    } catch (err) {
      setError(err.response?.data?.message || "Could not submit complaint.");
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="cp-page">
      <section className="cp-hero">
        <div>
          <span className="cp-eyebrow">Help & Support</span>
          <h1><T>Complaints</T></h1>
          <p>
            Had a problem with a service, a cancellation or someone's behaviour?
            Tell us and track the case timeline and priority-based resolution target.
          </p>
        </div>
        <div className="cp-hero-stats">
          <div>
            <strong>{total}</strong>
            <span>Total complaints</span>
          </div>
          <div><strong>{(statusCounts.open || 0) + (statusCounts["in-review"] || 0)}</strong><span>Unresolved</span></div>
        </div>
      </section>

      <div className="cp-layout">
        <form className="cp-form-card" onSubmit={handleSubmit}>
          <div className="cp-card-title">
            <MessageSquareWarning size={20} />
            <h2><T>File a complaint</T></h2>
          </div>

          <BookingSelector
            key={submittedId || "draft"}
            bookings={bookings}
            role={user.role}
            bookingId={bookingId}
            selected={selectedBooking}
            onSelect={selectBooking}
            error={bookingError}
            disabled={isSubmitting}
          />

          <label>
            <T>Type of complaint</T>
            <select name="category" value={form.category} onChange={handleChange} disabled={isSubmitting}>
              {Object.entries(categoryLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label>
            <T>Subject</T>
            <input
              name="subject"
              disabled={isSubmitting}
              value={form.subject}
              onChange={handleChange}
              maxLength={120}
              placeholder="Short summary of the problem"
            />
          </label>

          <label>
            <T>Description</T>
            <textarea
              name="description"
              disabled={isSubmitting}
              value={form.description}
              onChange={handleChange}
              maxLength={2000}
              rows={5}
              placeholder="What happened? Include dates and details."
            />
          </label>
          <label>Evidence (optional, up to 5 files)<input key={submittedId || "evidence"} type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(event) => setFiles([...event.target.files].slice(0, 5))} /></label>

          {error && <p ref={feedback} role="alert" className="cp-alert cp-alert-error">{error}</p>}
          {submittedId && (
            <p ref={feedback} role="status" className="cp-alert cp-alert-success">
              Your complaint has been submitted. Resolution target · {priorityHours[complaints.find(item=>item._id===submittedId)?.priority] || 24} hours.
            </p>
          )}

          <button type="submit" className="cp-button" disabled={isSubmitting || Boolean(bookingId && !selectedBooking)}>
            <Send size={16} />
            <T>{isSubmitting ? "Submitting..." : "Submit complaint"}</T>
          </button>
        </form>

        <section className="cp-list-section">
          <div className="cp-card-title">
            <LifeBuoy size={20} />
            <h2><T>Complaint cases</T></h2>
          </div>

          {listError && <p role="alert" className="cp-alert cp-alert-error">{listError}</p>}
          {loading && complaints.length === 0 && <div className="cp-empty">Loading...</div>}

          {!loading && !listError && complaints.length === 0 && (
            <div className="cp-empty">
              <ShieldAlert size={34} />
              <p>You haven't filed any complaints.</p>
            </div>
          )}

          <div className="cp-list">
            {complaints.map((complaint) => (
              <ComplaintCard key={complaint._id} complaint={complaint} onMessage={()=>loadComplaints()} update={statements=>
                setCases(prev=>({...prev,items:prev.items.map(item=>item._id===complaint._id ? {...item,statements} : item)}))}/>
            ))}
          </div>
          {complaints.length < total && (
            <button
              type="button"
              className="cp-button"
              onClick={() => loadComplaints(page + 1)}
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

function ComplaintCard({ complaint, update, onMessage }) {
  const {user} = useAuth();
  const reported = (complaint.againstUser?._id || complaint.againstUser) === (user.id || user._id);
  const [text,setText] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function reply(){
    setBusy(true);
    setError("");
    try {
      const {data} = await api.post("/complaints/"+complaint._id+"/statements",{text});
      update(data.statements);
      setText("");
    } catch(e) { setError(e.response?.data?.message || "Failed to save your statement."); }
    finally {setBusy(false);}
  }
  return (
    <article id={`complaint-${complaint._id}`} className={`cp-card cp-card-${complaint.status}`}>
      <div className="cp-card-top">
        <span className="cp-chip">{categoryLabels[complaint.category]}</span>
        <span className={`cp-status cp-status-${complaint.status}`}>
          {getStatusIcon(complaint.status)}
          {statusLabels[complaint.status]}
        </span>
        <span className={`cp-priority cp-priority-${complaint.priority?.toLowerCase() || "standard"}`}>{complaint.priority || "STANDARD"}</span>
      </div>

      <h3>{complaint.subject}</h3>
      <p className="cp-description">{complaint.description}</p>
      {reported && <p className="cp-alert cp-alert-error">A support case has been opened regarding this booking. You may submit your response and evidence below.</p>}
      {complaint.evidence?.map((file) => <EvidenceButton key={file.storedName} complaint={complaint} file={file} />)}

      <div className="cp-meta">
        <span>
          <CalendarDays size={14} />
          {formatDate(complaint.createdAt)}
        </span>
        {complaint.booking && (
          <span>Booking: {complaint.booking.jobTitle || "Service"}</span>
        )}
        {complaint.againstUser?.name && (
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
      <div aria-live="polite">
        {complaint.enforcements?.map((entry) => (
          <section key={entry._id || entry.createdAt} className={`cp-enforcement-notice ${entry.action === "lift" ? "cp-enforcement-lifted" : ""}`}>
            <strong>{enforcementLabels[entry.type] || entry.type}</strong>
            <small>{formatDate(entry.createdAt)}</small>
            <p>{entry.reason}</p>
          </section>
        ))}
      </div>
      {complaint.resolutionOutcome && (
        <div className="cp-admin-note">
          <strong>Resolution outcome:</strong> {complaint.resolutionOutcome}
        </div>
      )}
      {complaint.booking && <div className="feature-box">
        <strong><T>Dispute statements</T></strong>
        {complaint.statements?.map(item=><p key={item._id}><b>{item.role} · {formatDate(item.createdAt)}</b><br/>{item.text}</p>)}
        {["open","in-review"].includes(complaint.status) && (complaint.statements?.length || 0)<20 && <>
          <label><T>Visible to both parties and support</T>
            <textarea value={text} onChange={e=>setText(e.target.value)} maxLength={1000} rows={3} disabled={busy}/>
          </label>
          <button type="button" disabled={busy || !text.trim()} onClick={reply}><T>Add statement</T></button>
        </>}
        {error && <p role="alert">{error}</p>}
      </div>}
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
      <CaseThread complaint={complaint} onMessage={onMessage} />
    </article>
  );
}

export default MyComplaints;

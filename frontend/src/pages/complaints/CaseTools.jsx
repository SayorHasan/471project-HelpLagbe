import { useEffect, useRef, useState } from "react";
import { Download, FileText, Send, X } from "lucide-react";
import { downloadComplaintEvidence, sendComplaintMessage } from "../../services/complaintService";
import { refreshWorkspaceState } from "../../utils/workspaceState";
import { formatDate } from "./complaintHelpers";

export function EvidenceButton({ complaint, file }) {
  const [error, setError] = useState("");
  const download = async () => {
    try {
      const blob = await downloadComplaintEvidence(complaint._id, file.storedName);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.originalName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError("");
    } catch { setError("Could not download evidence."); }
  };
  return <><button type="button" className="cp-link-button" onClick={download}><Download size={14} />{file.originalName}</button>{error && <span role="alert">{error}</span>}</>;
}

export function CaseThread({ complaint, admin = false, onMessage, onFeedback }) {
  const [channel, setChannel] = useState("complainant");
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const send = async (event) => {
    event.preventDefault();
    if (!text.trim() && !files.length) return;
    setSending(true);
    setError("");
    try {
      let data = { text, ...(admin ? { channel } : {}) };
      if (files.length) {
        data = new FormData();
        data.append("text", text);
        if (admin) data.append("channel", channel);
        files.forEach((file) => data.append("evidence", file));
      }
      const result = await sendComplaintMessage(complaint._id, data);
      onMessage(complaint._id, result.message);
      setText("");
      setFiles([]);
      refreshWorkspaceState();
      onFeedback?.("Message sent.");
    } catch (err) { setError(err.response?.data?.message || "Could not send message."); }
    finally { setSending(false); }
  };
  return <section className="cp-thread" aria-label="Support case messages">
    <h4>Support thread</h4>
    <div className="cp-thread-messages" aria-live="polite">
      {!complaint.messages?.length && <p>No messages yet.</p>}
      {complaint.messages?.map((message) => <article className="cp-thread-message" key={message._id}>
        <strong>{message.sender?.name || message.senderRole || "Support"} {admin && <span>· {message.channel === "internal" ? "Internal admin note" : message.channel === "reported" ? "Reported user" : "Complainant"}</span>}</strong>
        <small>{formatDate(message.createdAt)}</small>
        {message.text && <p>{message.text}</p>}
        {message.attachments?.map((file) => <EvidenceButton key={file.storedName} complaint={complaint} file={file} />)}
      </article>)}
    </div>
    <form onSubmit={send}>
      {admin && <label>Channel<select value={channel} onChange={(event) => setChannel(event.target.value)}>
        <option value="complainant">Complainant</option>
        <option value="reported" disabled={!complaint.againstUser}>Reported User</option>
        <option value="internal">Internal Admin Note</option>
      </select></label>}
      <label>{admin ? "Message or internal note" : "Reply to support / submit evidence"}<textarea value={text} maxLength={2000} rows={2} onChange={(event) => setText(event.target.value)} /></label>
      <label>Evidence (up to 5 files)<input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(event) => setFiles([...event.target.files].slice(0, 5))} /></label>
      {error && <p role="alert" className="cp-alert cp-alert-error">{error}</p>}
      <button type="submit" className="cp-button" disabled={sending || (!text.trim() && !files.length)}><Send size={15} />{sending ? "Sending…" : "Send"}</button>
    </form>
  </section>;
}

export function EvidenceDrawer({ complaint, onClose }) {
  const close = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    close.current?.focus();
    const key = (event) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); previous?.focus?.(); };
  }, [onClose]);
  const snapshot = complaint.evidenceSnapshot;
  return <div className="cp-modal-backdrop" onClick={onClose}>
    <section role="dialog" aria-modal="true" aria-labelledby="cp-evidence-title" className="cp-evidence-modal" onClick={(event) => event.stopPropagation()}>
      <header><h2 id="cp-evidence-title">Evidence snapshot</h2><button type="button" ref={close} onClick={onClose} aria-label="Close evidence"><X size={20} /></button></header>
      {!snapshot ? <p>No booking evidence snapshot is available for this case.</p> : <>
        <p>Read-only snapshot captured {formatDate(snapshot.capturedAt)}.</p>
        <p className="cp-evidence-hint">Integrity digest: {snapshot.digest}</p>
        <dl className="cp-evidence-details">
          <div><dt>Booking</dt><dd>{snapshot.booking.jobTitle || "Service"} · {snapshot.booking._id}</dd></div>
          <div><dt>Status</dt><dd>{snapshot.booking.status}</dd></div>
          <div><dt>Agreed amount</dt><dd>৳{snapshot.booking.agreedPrice}</dd></div>
          <div><dt>Payment status</dt><dd>{snapshot.booking.paymentStatus || "unpaid"}{snapshot.booking.paymentMethod ? ` · ${snapshot.booking.paymentMethod}` : ""}</dd></div>
          <div><dt>Service</dt><dd>{snapshot.booking.jobCategory} · {snapshot.booking.serviceArea}</dd></div>
        </dl>
        <h3>Booking chat transcript ({snapshot.messages?.length || 0})</h3>
        {!snapshot.messages?.length && <p>No chat messages at filing time.</p>}
        {snapshot.messages?.map((message) => <article className="cp-thread-message" key={message._id}><strong>{message.sender === complaint.complainant?._id || message.sender === complaint.complainant ? "Complainant" : "Reported user"}</strong><small>{formatDate(message.createdAt)}</small><p>{message.text}</p>{message.imageUrl && <a href={message.imageUrl} target="_blank" rel="noreferrer">View image</a>}</article>)}
      </>}
      {!!complaint.evidence?.length && <h3>Submitted evidence</h3>}
      {complaint.evidence?.map((file) => <EvidenceButton key={file.storedName} complaint={complaint} file={file} />)}
      <p className="cp-evidence-hint"><FileText size={15} /> The original snapshot is immutable and is not changed by later messages or booking updates.</p>
    </section>
  </div>;
}

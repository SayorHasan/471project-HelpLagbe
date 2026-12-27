import { useState } from "react";
import { T } from "../../Language";
import api from "../../services/api";
import "./actions.css";

export default function FinanceActions({ job, role, refresh }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [commission, setCommission] = useState("");
  const [reference, setReference] = useState("");
  const { refund, payout } = job;
  const admin = role === "admin";
  const provider = role === "provider";
  const amount = job.paymentAmount ?? job.agreedPrice;
  const blocked = ["requested", "approved", "refunded"].includes(refund?.status);
  const withdraw = provider && !blocked && !payout && ["card", "sslcommerz"].includes(job.paymentMethod);
  const decide = admin && refund?.status === "requested";
  const settle = admin && payout?.status === "requested" && !blocked;
  const request = role === "customer" && !refund;
  const reimburse = admin && refund?.status === "approved";
  if (!refund && !payout && !withdraw && !request) return null;

  async function act(action) {
    if (["approve-refund","decline-refund","decline-payout"].includes(action) &&
        !window.confirm("Confirm this financial decision?")) return;
    if (action.startsWith("record-") && !window.confirm("Confirm the external transfer has already been completed?")) return;
    setBusy(true);
    setError("");
    try {
      await api.post("/finance/" + job._id, { action, reason, reference, commission: commission === "" ? null : Number(commission) });
      await refresh();
    } catch (err) {
      setError(err.response?.data?.message || "Could not save this request.");
    } finally { setBusy(false); }
  }
  function button(key, label, disabled = false) {
    return <button type="button" disabled={busy || disabled} onClick={() => act(key)}><T>{label}</T></button>;
  }
  return <section className="job-tools">
    {refund && <>
      <strong><T>Refund</T> · <T>{refund.status}</T> · ৳{amount}</strong>
      <small>{new Date(refund.requestedAt).toLocaleDateString("en-GB")} · {refund.reason}</small>
      {refund.decision && <p>{refund.decision}</p>}
      {refund.reference && <p><T>Reference</T> · {refund.reference}</p>}
      {refund.status === "approved" && <p><T>Approved, awaiting transfer</T></p>}
    </>}
    {payout && <>
      <strong><T>Withdrawal</T> · <T>{payout.status}</T> · {new Date(payout.requestedAt).toLocaleDateString("en-GB")}</strong>
      {payout.reason && <p>{payout.reason}</p>}
      {payout.status === "paid" && <p><T>Commission</T> ৳{payout.commission} · <T>Payout</T> ৳{payout.amount} · {payout.reference}</p>}
    </>}
    {withdraw && button("withdraw", "Request withdrawal")}
    {(request || decide || settle) && <label><T>Reason</T>
      <input maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />
    </label>}
    {request && button("refund", "Request full refund", !reason.trim())}
    {decide && <div>{button("approve-refund", "Approve refund")}{button("decline-refund", "Decline refund", !reason.trim())}</div>}
    {settle && <label><T>Commission</T> (৳)
      <input type="number" min="0" step=".01" value={commission} onChange={e => setCommission(e.target.value)} />
      {commission !== "" && <span><T>Payout</T> ৳{(amount - Number(commission)).toFixed(2)}</span>}
    </label>}
    {(settle || reimburse) && <>
      <p><T>Record only after transferring the money externally.</T></p>
      <label><T>Transfer reference</T><input maxLength={100} value={reference} onChange={e => setReference(e.target.value)} /></label>
      <div>
        {reimburse && button("record-refund", "Record refund", !reference.trim())}
        {settle && button("record-payout", "Record payout", !reference.trim() || commission === "")}
        {settle && button("decline-payout", "Decline withdrawal", !reason.trim())}
      </div>
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

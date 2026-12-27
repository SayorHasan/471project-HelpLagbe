import { T } from "../../Language";
import { useState } from "react";
import api from "../../services/api";

async function invoice(booking, receipt) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF();
  // Browser text shaping keeps Bengali names and service titles legible.
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 1240, 1754);
  function text(str, y, size = 34, color = "#142034") {
    ctx.fillStyle = color;
    ctx.font = "600 " + size + "px Inter, sans-serif";
    ctx.fillText(String(str), 100, y, 1040);
  }
  const paid = booking.paymentStatus === "paid";
  text("HelpLagbe", 140, 60, "#ce1743");
  text((receipt ? "Payment receipt" : "Service invoice") + "   /   HL-" + booking._id, 225);
  const rows = [
    ["Customer", booking.customer.name], ["Provider", booking.provider.name],
    ["Service", booking.jobTitle || booking.request?.title || booking.jobCategory],
    ["Scheduled start (Dhaka)", new Date(booking.startTime).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })],
    ["Agreed service charge", "BDT " + booking.agreedPrice],
    ["Payment method", booking.paymentMethod || "Not selected"],
    ["Payment status", booking.refund?.status === "refunded" ? "Refunded in full" : booking.paymentStatus || "unpaid"],
    ["Amount received", "BDT " + (paid && booking.refund?.status !== "refunded" ? booking.paymentAmount ?? booking.agreedPrice : 0)],
  ];
  if (receipt && booking.paymentPaidAt) rows.push(["Paid (Dhaka)", new Date(booking.paymentPaidAt).toLocaleString("en-GB",{timeZone:"Asia/Dhaka"})]);
  rows.forEach(([label, value], i) => {
    text(label, 360 + i * 145, 26, "#526172");
    text(value, 410 + i * 145);
  });
  text("Generated " + new Date().toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) + " (Dhaka)", 1600, 26);
  doc.addImage(canvas, "PNG", 0, 0, 210, 297, undefined, "FAST");
  doc.save((receipt ? "Receipt-HL-" : "HL-") + booking._id + ".pdf");
}

export function BookingTools({ booking, userId, refresh }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [date, setDate] = useState("");
  const proposal = booking.reschedule;
  async function act(action) {
    setBusy(true);
    setError("");
    try {
      if (action === "invoice" || action === "receipt") return await invoice(booking, action === "receipt");
      await api.post("/bookings/" + booking._id + "/reschedule", {
        action, proposalId: proposal?._id,
        startTime: action === "propose" ? date + ":00+06:00" : undefined,
      });
      setDate("");
      await refresh();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to complete this action.");
    } finally { setBusy(false); }
  }
  if (!["confirmed", "completed"].includes(booking.status)) return null;
  return <section className="job-tools">
    {booking.status === "completed" ?
      <><button disabled={busy} onClick={() => act("invoice")}><T>Download invoice (PDF)</T></button>
        {booking.paymentStatus === "paid" && <button disabled={busy} onClick={() => act("receipt")}><T>Download receipt (PDF)</T></button>}</> :
      <>
        <h2><T>Reschedule booking</T></h2>
        {proposal && <p><T>Proposed time</T> • {new Date(proposal.startTime).toLocaleString("en-GB", {
          timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short"
        })} <T>(Dhaka)</T> • <T>{proposal.status}</T></p>}
        {booking.earlyStartRequest?.status === "pending" ? <p><T>Resolve the early start request first.</T></p> :
          proposal?.status === "pending" ? <div>
            {proposal.proposedBy === userId ?
              <button disabled={busy} onClick={() => act("withdraw")}><T>Withdraw proposal</T></button> :
              <>
                <button className="job-primary" disabled={busy} onClick={() => act("accept")}><T>Accept time</T></button>
                <button disabled={busy} onClick={() => act("decline")}><T>Decline</T></button>
              </>}
          </div> :
          <form onSubmit={e => { e.preventDefault(); act("propose"); }}>
            <label><T>New start time (Dhaka)</T>
              <input type="datetime-local" required value={date} onChange={e => setDate(e.target.value)} />
            </label>
            <button disabled={busy}><T>Propose new time</T></button>
          </form>}
        <small><T>The original booking stays in place until the other person accepts.</T></small>
      </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

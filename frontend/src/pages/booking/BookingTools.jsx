import { T } from "../../Language";
import { useState } from "react";
import api from "../../services/api";

async function downloadDocument(booking, kind) {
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
  const receipt = kind === "receipt";
  const refunded = booking.refund?.status === "refunded";
  const accent = receipt ? "#08745e" : "#ce1743";
  const number = (receipt ? "RCT-" : "INV-") + booking._id;
  const date = value => value ? new Date(value).toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short",
  }) : "Not recorded";
  const money = amount => "BDT " + amount.toLocaleString("en-BD", {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
  const service = booking.jobTitle || booking.request?.title || booking.jobCategory;
  const customer = booking.customer?.name || "Not recorded";
  const provider = booking.provider?.name || "Not recorded";
  function field(label, value, y) {
    text(label, y, 26, "#526172");
    text(value, y + 46);
  }
  function banner(label, value, y) {
    ctx.fillStyle = receipt ? "#e7f8f3" : "#fff1f4";
    ctx.fillRect(80, y, 1080, 160);
    text(label, y + 52, 28, accent);
    text(value, y + 120, 50, accent);
  }
  const title = receipt ? "Payment receipt" : "Service invoice";
  doc.setProperties({ title: title + " " + number });
  text("HelpLagbe", 116, 48, "#ce1743");
  text(title, 226, 64, accent);
  text(number, 284, 28, "#526172");
  if (receipt) {
    const amount = booking.paymentAmount ?? booking.agreedPrice;
    const ref = booking.localTransaction || booking.stripePaymentIntentId;
    const method = { cash:"Cash", card:"Card", sslcommerz:"SSLCommerz" }[booking.paymentMethod]
      || (booking.stripeCheckoutSessionId || booking.stripePaymentIntentId ? "Card" : "Not recorded");
    banner(refunded ? "Original payment  /  Refunded in full" : "Payment received", money(amount), 340);
    field("Paid by", customer, 583);
    field("Service provider", provider, 703);
    field("Service", service, 823);
    field("Paid on (Dhaka)", date(booking.paymentPaidAt || booking.cashConfirmedAt), 943);
    field("Payment method", method, 1063);
    field(ref ? "Transaction reference" : "Booking reference", ref || booking._id, 1183);
    if (refunded) {
      field("Full refund (Dhaka)", money(amount) + "  /  " + date(booking.refund.completedAt), 1303);
      text("Net payment: " + money(0), 1470, 36, accent);
    }
  } else {
    field("Bill to", customer, 398);
    field("Service provided by", provider, 533);
    field("Service", service, 668);
    field("Category", booking.jobCategory || booking.request?.category || "Not recorded", 803);
    field("Scheduled time (Dhaka)", date(booking.startTime) +
      (booking.endTime ? "  –  " + date(booking.endTime) : ""), 938);
      if (booking.pricing?.discount) {
        field("Package less coupon " + booking.pricing.coupon,
          money(booking.pricing.packagePrice) + " − " + money(booking.pricing.discount), 1073);
      } else field("Agreed service charge", money(booking.agreedPrice), 1073);
    banner("Invoice total", money(booking.agreedPrice), 1195);
    text("Status: " + (refunded ? "Refunded in full" : booking.paymentStatus || "unpaid"), 1430);
    text("This invoice lists service charges. It is not proof of payment.", 1490, 26, "#526172");
  }
  text("Booking ID: " + booking._id, 1590, 26, "#526172");
  text("Generated " + date(new Date()) + " (Dhaka)", 1640, 26, "#526172");
  doc.addImage(canvas, "PNG", 0, 0, 210, 297, undefined, "FAST");
  doc.save("HelpLagbe-" + number + ".pdf");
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
      if (action === "invoice" || action === "receipt") return await downloadDocument(booking, action);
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
      <div className="booking-documents">
        <button type="button" disabled={busy} onClick={() => act("invoice")}>
          <T>Download invoice (PDF)</T><small><T>Service details and agreed charges</T></small>
        </button>
        {booking.paymentStatus === "paid" &&
          <button type="button" disabled={busy} onClick={() => act("receipt")}>
            <T>Download receipt (PDF)</T><small><T>Payment amount, date and method</T></small>
          </button>}
      </div> :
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

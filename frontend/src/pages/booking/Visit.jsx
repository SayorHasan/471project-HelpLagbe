import { Revisit, Charges } from "../../components/Business";
import { useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import { T } from "../../Language";
import { Favourite, BookAgain } from "../../components/customer/CustomerTools";

const date = value => new Date(value).toLocaleString("en-GB", {
  timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short",
});

export default function Visit({ booking, customer, refresh, early, now }) {
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { status, arrivedAt, onTheWayAt, workSubmittedAt, warrantyUntil } = booking;
  const report = "/customer/complaints?bookingId=" + booking._id;
  const done = status === "completed";
  const working = status === "in-progress";
  const waiting = status === "confirmed";
  const submit = working && !workSubmittedAt && !customer;
  const hasPhoto = booking.afterImages?.length > 0;

  async function advance(action) {
    setBusy(true);
    setError("");
    try {
      await api.post("/bookings/" + booking._id + "/visit", { action, notes });
      await refresh();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update visit.");
    } finally { setBusy(false); }
  }

  return <section className={[
    "visit-panel",
    customer && "customer-kit customer-visit",
    done && "visit-completed",
  ].filter(Boolean).join(" ")}>
    <strong>{date(booking.startTime)} (Dhaka)</strong>
    {waiting && <>
      <b><T>{arrivedAt ? (customer ? "Provider has arrived" : "Arrived") : onTheWayAt ? (customer ? "Provider on the way" : "On the way") : "Booking confirmed"}</T></b>
      {!customer && !arrivedAt && <div className="visit-actions">
        <button className="visit-primary" disabled={busy} onClick={() => advance(onTheWayAt ? "arrive" : "travel")}>
          <T>{onTheWayAt ? "Arrived" : "On the way"}</T>
        </button>
      </div>}
      {customer && !arrivedAt && <T>Your start code will be available after arrival at the agreed time.</T>}
      {arrivedAt && early && <T>Wait for the scheduled time or agree to an early start.</T>}
      {arrivedAt && !early && !customer && <T>Ask for the start code to begin work.</T>}
    </>}
    {working && !workSubmittedAt && customer && <T>Work in progress. Check the notes and photos before confirming.</T>}
    {submit && <>
      <label htmlFor="visit-notes"><T>Completion notes</T></label>
      <textarea id="visit-notes" rows="3" maxLength={1500} value={notes} onChange={e => setNotes(e.target.value)} />
      <div className="visit-actions">
        <a href="#work-evidence"><T>{hasPhoto ? "Check work photos" : "Upload an after photo"}</T></a>
        <button className="visit-primary" disabled={busy || !notes.trim() || !hasPhoto}
          onClick={() => advance("submit")}><T>Submit for customer review</T></button>
      </div>
      <small><T>Notes and photos cannot be changed after submission.</T></small>
    </>}
    {workSubmittedAt && <>
      <b><T>Completion notes</T> · {date(workSubmittedAt)}</b>
      <div style={{ whiteSpace: "pre-wrap" }}>{booking.completionNotes}</div>
      {working && (customer ? <div className="visit-actions">
        <a href="#review-photos"><T>Review photos before confirming</T></a>
        <Link to={report}><T>Report a problem</T></Link>
      </div> : <T>Awaiting customer review and completion code.</T>)}
    </>}
    <Charges job={booking}/>
    {done && (warrantyUntil || booking.revisit) && <Revisit job={booking} customer={customer} refresh={refresh}/>}
    {done && customer && <T>{booking.paymentStatus === "paid"
      ? "Download your invoice and rate the service." : "Complete payment to get your invoice."}</T>}
    {!!booking.warrantyDays && !(done && (warrantyUntil || booking.revisit)) && <span>{booking.warrantyDays} <T>warranty days</T>
      {warrantyUntil && <> · <T>Warranty ends</T> {date(warrantyUntil)} (Dhaka)</>}</span>}
    <div className="visit-actions">
      <Link to={customer ? "/customer/history" : "/provider/history"}><T>Service History</T></Link>
      {done && customer && <>
        <BookAgain booking={booking} />
        <Favourite provider={booking.provider} />
        {warrantyUntil && new Date(warrantyUntil).getTime() > now &&
          <Link to={report + "&warranty=1"}><T>Report a warranty problem</T></Link>}
      </>}
    </div>
    {error && <p role="alert">{error}</p>}
  </section>;
}

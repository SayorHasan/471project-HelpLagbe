import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import Notification from "../models/Notification.js";
import { emitToUsers } from "../realtime.js";

const local = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short",
});

export async function createBookingAlerts(job, title, session, roles = ["customer", "provider"]) {
  const message = (job.jobTitle || "Service") + " · " + local.format(job.startTime) +
    " (Dhaka) · ৳" + job.agreedPrice;
  return Notification.insertMany(roles.map(role => ({
    recipient: job[role], type: "booking-progress", title, message,
    targetPath: "/" + role + "/bookings/" + job.id,
  })), { session });
}

export function publishAlerts(notices) {
  for (const notice of notices) {
    try { emitToUsers([notice.recipient], "notification:new", notice.toObject()); }
    catch (error) { console.error("Booking notification delivery failed", error.message); }
  }
}

export async function sendUpcomingReminders(now = new Date()) {
  const due = {
    status: "confirmed",
    startTime: { $gt: now, $lte: new Date(now.getTime() + 3600000) },
    $expr: { $ne: [{ $ifNull: ["$remindedFor", null] }, "$startTime"] },
  };
  const jobs = await Booking.find(due).select("_id").sort({ startTime: 1 }).limit(100).lean();
  for (const { _id } of jobs) {
    const alerts = await mongoose.connection.transaction(async session => {
      const job = await Booking.findOne({ ...due, _id }).session(session);
      if (!job) return [];
      // The claim and both notices commit together, even with multiple API processes.
      job.remindedFor = job.startTime;
      await job.save({ session, timestamps: false });
      return createBookingAlerts(job, "Booking starts within an hour", session);
    });
    publishAlerts(alerts);
  }
}

let timer;
export function startBookingReminders() {
  if (timer) return;
  const tick = () => sendUpcomingReminders().catch(err => console.error("Booking reminder failed", err.message));
  tick();
  timer = setInterval(tick, 60000);
  timer.unref();
}

export function stopBookingReminders() {
  clearInterval(timer);
  timer = undefined;
}

export function verificationBlock(job) {
  if (job.status === "confirmed" && !job.arrivedAt) return "Mark arrival before verifying the start.";
  if (job.status === "in-progress" && !job.workSubmittedAt) return "Submit completion notes and work photos first.";
  return null;
}

export async function advanceVisit(req, res) {
  const { bookingId } = req.params;
  const { action, notes } = req.body || {};
  if (!mongoose.isObjectIdOrHexString(bookingId) || !["travel", "arrive", "submit"].includes(action))
    return res.status(400).json({ message: "Invalid visit update." });
  const match = { _id: bookingId, provider: req.user._id, status: "confirmed" };
  const set = {};
  let title;
  if (action === "travel") {
    match.onTheWayAt = null;
    set.onTheWayAt = new Date();
    title = "Your provider is on the way";
  } else if (action === "arrive") {
    match.onTheWayAt = { $ne: null };
    match.arrivedAt = null;
    set.arrivedAt = new Date();
    title = "Your provider has arrived";
  } else {
    if (typeof notes !== "string" || !notes.trim() || notes.length > 1500)
      return res.status(400).json({ message: "Add completion notes of up to 1,500 characters." });
    match.status = "in-progress";
    match.workSubmittedAt = null;
    match["afterImages.0"] = { $exists: true };
    set.workSubmittedAt = new Date();
    set.completionNotes = notes.trim();
    title = "Review the completed work and confirm or report a problem";
  }
  const result = await mongoose.connection.transaction(async session => {
    const job = await Booking.findOneAndUpdate(match, { $set: set }, { session, returnDocument: "after" });
    if (!job) return null;
    const notices = await createBookingAlerts(job, title, session, ["customer"]);
    return { job, notices };
  });
  if (!result) return res.status(409).json({ message: "Check the visit stage and upload an after photo before submitting work." });
  publishAlerts(result.notices);
  emitToUsers([result.job.customer, result.job.provider], "booking:updated", { bookingId, status: result.job.status });
  return res.json({ success: true });
}

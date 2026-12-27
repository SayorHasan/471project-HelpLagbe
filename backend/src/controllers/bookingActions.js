import { conflicts } from "../utils/jobFit.js";
import { getProviderBusyBookings } from "../utils/providerAvailability.js";
import { verificationBlock } from "../services/bookingJourney.js";
import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import Availability from "../models/Availability.js";
import ServiceRequest from "../models/ServiceRequest.js";
import checkProviderAvailability from "../utils/checkProviderAvailability.js";
import { JobCode, newCode } from "../utils/jobCode.js";
import { emitToUsers } from "../realtime.js";
import { createAdministrativeNotifications } from "../utils/administrativeNotifications.js";

function reject(message, status = 409) {
  throw Object.assign(new Error(message), { status });
}

async function validateSlot(booking, start, end, session) {
  if (!(start > new Date()) || !Number.isFinite(end.getTime()) || start.getTime() === booking.startTime.getTime())
    reject("Choose a different future time.", 400);
  // Share the same write lock as quotation acceptance.
  const schedule = await Availability.findOneAndUpdate(
    { provider: booking.provider }, { $inc: { bookingVersion: 1 } }, { session }
  );
  if (!schedule) reject("Provider has no schedule.");
  const check = checkProviderAvailability(schedule, start, end);
  if (!check.available) reject(check.message);
  if (conflicts(schedule, await getProviderBusyBookings([booking.provider], session, booking._id), start, end))
    reject("Provider travel buffer or daily limit prevents this change.");
  const conflict = await Booking.exists({
    _id: { $ne: booking._id },
    $or: [{ provider: booking.provider }, { customer: booking.customer }],
    status: { $in: ["confirmed", "in-progress"] },
    startTime: { $lt: end }, endTime: { $gt: start },
  }).session(session);
  if (conflict) reject("This time overlaps another booking.");
}

async function changeTime(booking, user, body, session) {
  if (booking.status !== "confirmed" || booking.earlyStartRequest?.status === "pending")
    reject("Only confirmed bookings without a pending early start can be rescheduled.");
  const { action, proposalId, startTime } = body;
  const proposal = booking.reschedule;
  const pending = proposal?.status === "pending";
  if (action === "propose") {
    if (pending) reject("A proposal is already waiting for a decision.");
    if (typeof startTime !== "string" || !/(Z|[+-]\d\d:\d\d)$/.test(startTime))
      reject("Include the time zone.", 400);
    const start = new Date(startTime);
    const end = new Date(start.getTime() + (booking.endTime - booking.startTime));
    await validateSlot(booking, start, end, session);
    booking.reschedule = { proposedBy: user._id, startTime: start, endTime: end, status: "pending" };
  } else {
    if (!pending || proposal.id !== proposalId) reject("This proposal is no longer pending.");
    if (!["accept", "decline", "withdraw"].includes(action)) reject("Invalid decision.", 400);
    if (proposal.proposedBy.equals(user._id) !== (action === "withdraw"))
      reject("Only the other participant can accept or decline.", 403);
    if (action === "accept") {
      await validateSlot(booking, proposal.startTime, proposal.endTime, session);
      booking.startTime = proposal.startTime;
      booking.endTime = proposal.endTime;
      booking.onTheWayAt = null;
      booking.arrivedAt = null;
      booking.remindedFor = null;
      booking.earlyStartRequest = null;
      booking.verificationRequestedAt = null;
      await JobCode.deleteOne({ _id: booking._id }, { session });
      await ServiceRequest.updateOne({ _id: booking.request },
        { $set: { preferredStart: proposal.startTime } }, { session });
    }
    proposal.status = { accept: "accepted", decline: "declined", withdraw: "withdrawn" }[action];
  }
  booking.scheduleLog.push({at:new Date(),action:booking.reschedule.status,actor:user.role,start:booking.reschedule.startTime});
  await booking.save({ session });
}

// Only a prompt is sent. The secret is issued separately to the signed-in customer.
export async function requestVerification(req, res) {
  const { bookingId } = req.params;
  const stage = req.body?.stage;
  if (!mongoose.isObjectIdOrHexString(bookingId) || !["in-progress", "completed"].includes(stage))
    return res.status(400).json({ message: "Invalid verification request." });
  const start = stage === "in-progress";
  const booking = await Booking.findOneAndUpdate({
    _id: bookingId, provider: req.user._id,
    ...(start ? { arrivedAt: { $ne: null } } : { workSubmittedAt: { $ne: null } }),
    status: start ? "confirmed" : "in-progress",
    ...(start && { $or: [{ startTime: { $lte: new Date() } }, { "earlyStartRequest.status": "approved" }] }),
    $nor: [{ verificationRequestedAt: { $gt: new Date(Date.now() - 60000) } }],
  }, { $set: { verificationRequestedAt: new Date() } }, { timestamps: false });
  if (booking) {
    await createAdministrativeNotifications([{
      recipientId: booking.customer, type: "booking-verification",
      title: start ? "Your provider is ready to start" : "Confirm job completion",
      message: start ? "Open the booking to generate a code once your provider arrives."
        : "Open the booking and share the completion code only if the work is finished.",
      targetPath: "/customer/bookings/" + bookingId,
    }]);
  }
  return res.sendStatus(204);
}

export async function bookingAction(req, res) {
  const { bookingId } = req.params;
  if (!mongoose.isObjectIdOrHexString(bookingId)) return res.status(400).json({ message: "Invalid ID." });
  const issue = req.route.path === "/:bookingId/code";
  try {
    const result = await mongoose.connection.transaction(async session => {
      const booking = await Booking.findById(bookingId).session(session);
      if (!booking) reject("Booking not found.", 404);
      const customer = req.user.role === "customer" && booking.customer.equals(req.user._id);
      const provider = req.user.role === "provider" && booking.provider.equals(req.user._id)
        && req.user.providerVerification === "approved";
      if (!customer && !provider) reject("Access denied.", 403);
      if (!issue) {
        await changeTime(booking, req.user, req.body || {}, session);
        return { booking, customer };
      }
      if (!customer) reject("Only the customer can generate codes.", 403);
      const stage = { confirmed: "in-progress", "in-progress": "completed" }[booking.status];
      if (!stage || req.body?.stage !== stage) reject("Refresh the booking to check its current stage.");
      if (stage === "in-progress" && booking.startTime > new Date() &&
          booking.earlyStartRequest?.status !== "approved") reject("Wait for the booked time or approve an early start.");
      const blocked = verificationBlock(booking);
      if (blocked) reject(blocked);
      const previous = await JobCode.findById(bookingId).session(session);
      if (previous && Date.now() - previous.issuedAt < 15000) reject("Wait 15 seconds before regenerating.", 429);
      const { value, record } = newCode(booking._id, stage);
      // Serialize issuance against cancellation, progress and time changes.
      await Booking.updateOne({ _id: bookingId }, { $inc: { __v: 1 } }, { session, timestamps: false });
      await JobCode.replaceOne({ _id: bookingId }, record, { session, upsert: true });
      return { code: value, issuedAt: record.issuedAt, expiresAt: record.expiresAt, stage,
        provider: booking.provider };
    });
    if (issue) {
      const { provider, ...issued } = result;
      // Refresh the provider list and invalidate older customer tabs without sending the secret.
      try {
        emitToUsers([provider, req.user._id], "booking:code-issued", {
          bookingId, stage: issued.stage, issuedAt: issued.issuedAt,
        });
      } catch (error) {
        console.error("Code status refresh failed", error.message);
      }
      return res.set("Cache-Control", "no-store").json({ ...issued, serverTime: Date.now() });
    }
    const { booking, customer } = result;
    try {
      emitToUsers([booking.customer, booking.provider], "booking:updated",
        { bookingId, status: booking.status, requestId: String(booking.request) });
    } catch (error) {
      console.error("Schedule refresh failed", error.message);
    }
    const date = booking.reschedule.startTime.toLocaleString("en-GB", { timeZone: "Asia/Dhaka" });
    await createAdministrativeNotifications([{
      recipientId: customer ? booking.provider : booking.customer,
      type: "booking-reschedule", title: "Booking time change",
      message: "Proposed time " + date + " (Dhaka) • " + booking.reschedule.status,
      targetPath: "/" + (customer ? "provider" : "customer") + "/bookings/" + bookingId,
    }]).catch(error => console.error("Schedule notification failed", error.message));
    return res.json({ booking });
  } catch (error) {
    if (!error.status) console.error("Booking action failed", error.message);
    return res.status(error.status || 500).json({ message: error.status ? error.message : "Booking action failed." });
  }
}

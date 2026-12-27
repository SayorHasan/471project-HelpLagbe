import { requireAccess } from "../utils/adminAccess.js";
import express from "express";
import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import { authorizeRoles, protect } from "../middleware/authMiddleware.js";
import { emitToUsers } from "../realtime.js";
import { createAdministrativeNotifications } from "../utils/administrativeNotifications.js";

const router = express.Router();
router.use(protect, requireAccess("finance"));

router.get("/", authorizeRoles("admin"), async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const match = { $or: [{ refund: { $exists: true } }, { payout: { $exists: true } }] };
  const entries = await Booking.find(match)
    .select("jobTitle agreedPrice paymentAmount paymentMethod paymentPaidAt refund +payout customer provider")
    .populate("customer provider", "name").sort({ updatedAt: -1, _id: -1 })
    .skip((page - 1) * 20).limit(21);
  res.json({ entries: entries.slice(0, 20), more: entries.length > 20 });
});

router.post("/:id", authorizeRoles("admin", "provider", "customer"), async (req, res) => {
  const { action, reason, reference, commission } = req.body || {};
  const { role, _id: actor } = req.user;
  const error = (message, code = 400) => res.status(code).json({ message });
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return error("Invalid booking.");
  const filter = { _id: req.params.id, status: "completed", paymentStatus: "paid" };
  if (role !== "admin") filter[role] = actor;
  const job = await Booking.findOne(filter).select("+payout");
  if (!job) return error("Paid booking not found.", 404);
  const amount = Math.round((job.paymentAmount ?? job.agreedPrice) * 100);
  const now = new Date();
  const note = typeof reason === "string" ? reason.trim() : "";
  const ref = typeof reference === "string" ? reference.trim() : "";
  const set = {};
  if (["refund", "decline-refund", "decline-payout"].includes(action) && (!note || note.length > 500))
    return error("Provide a reason of up to 500 characters.");
  if (["record-refund", "record-payout"].includes(action) && (!ref || ref.length > 100))
    return error("Enter the external payment reference.");
  if (role === "customer" && action === "refund") {
    filter.refund = null;
    set.refund = { status: "requested", reason: note, requestedAt: now };
  } else if (role === "provider" && action === "withdraw" && req.user.providerVerification === "approved") {
    filter.paymentMethod = { $in: ["card", "sslcommerz"] };
    filter.payout = null;
    filter["refund.status"] = { $nin: ["requested", "approved", "refunded"] };
    set.payout = { status: "requested", requestedAt: now };
  } else if (role === "admin" && ["approve-refund", "decline-refund"].includes(action)) {
    filter["refund.status"] = "requested";
    set["refund.status"] = action === "approve-refund" ? "approved" : "declined";
    set["refund.decision"] = note.slice(0, 500);
    set["refund.decidedBy"] = actor;
    set["refund.decidedAt"] = now;
    if (action === "approve-refund" && job.payout?.status === "requested") {
      set["payout.status"] = "declined";
      set["payout.reason"] = "Refund approved";
      set["payout.decidedAt"] = now;
      set["payout.decidedBy"] = actor;
    }
  } else if (role === "admin" && action === "record-refund") {
    filter["refund.status"] = "approved";
    set["refund.status"] = "refunded";
    set["refund.reference"] = ref;
    set["refund.completedAt"] = now;
    set["refund.completedBy"] = actor;
  } else if (role === "admin" && ["record-payout", "decline-payout"].includes(action)) {
    filter["payout.status"] = "requested";
    filter["refund.status"] = { $nin: ["requested", "approved", "refunded"] };
    set["payout.decidedBy"] = actor;
    set["payout.decidedAt"] = now;
    if (action === "record-payout") {
      if (typeof commission !== "number" || !Number.isFinite(commission) ||
          commission < 0 || Math.round(commission * 100) >= amount ||
          Math.abs(commission * 100 - Math.round(commission * 100)) > 0.00001)
        return error("Enter a commission below the booking amount, with up to two decimal places.");
      set["payout.status"] = "paid";
      set["payout.reference"] = ref;
      set["payout.commission"] = commission;
      set["payout.amount"] = (amount - Math.round(commission * 100)) / 100;
    } else {
      set["payout.status"] = "declined";
      set["payout.reason"] = note;
    }
  } else return error("Action not permitted.", 403);

  const updated = await Booking.findOneAndUpdate(filter, { $set: set }, { returnDocument: "after" }).select("+payout");
  if (!updated) return error("This request is no longer available. Refresh the booking.", 409);
  const refund = action.includes("refund");
  const state = refund ? updated.refund.status : updated.payout.status;
  const people = refund ? [job.provider, job.customer] : [job.provider];
  try {
    emitToUsers(people, "booking:updated", { bookingId: job.id, status: job.status });
    if (role === "admin") await createAdministrativeNotifications(people.map(recipientId => ({
      recipientId, type: "booking-finance", title: refund ? "Refund update" : "Withdrawal update",
      message: (job.jobTitle || "Booking") + " • " + state,
      targetPath: recipientId.equals(job.provider) ? "/provider/earnings" : "/customer/bookings/" + job.id,
    })));
  } catch (err) { console.error("Finance update notification failed", err.message); }
  res.json({ status: state });
});

export default router;

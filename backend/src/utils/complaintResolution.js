import { createHash } from "node:crypto";
import Booking from "../models/Booking.js";
import Complaint from "../models/Complaint.js";
import Message from "../models/Message.js";
import User from "../models/User.js";
import { emitToUsers } from "../realtime.js";

export const UNRESOLVED = ["open", "in-review"];
export const VERDICTS = {
  favor_complainant: { label: "Resolved - Favor Complainant", status: "resolved" },
  favor_reported: { label: "Resolved - Favor Reported User", status: "resolved" },
  mutual_settlement: { label: "Mutual Settlement / Partial Refund", status: "resolved" },
  formal_warning: { label: "Formal Warning Issued", status: "resolved" },
  account_suspended: { label: "Account Suspended", status: "resolved" },
  dismissed: { label: "Dismissed - Unfounded", status: "rejected" },
};

const id = (value) => value?._id?.toString() || value?.toString() || null;
const pick = (value, keys) => Object.fromEntries(keys.filter((key) => value?.[key] !== undefined).map((key) => [key, value[key]]));

export const captureBookingEvidence = async (booking) => {
  const messages = await Message.find({
    booking: booking._id,
    sender: { $in: [booking.customer, booking.provider].filter(Boolean) },
  }).sort({ createdAt: 1, _id: 1 }).lean();
  const details = pick(booking, [
    "_id", "request", "quotation", "customer", "provider", "jobTitle", "jobCategory", "jobDescription",
    "serviceAddress", "serviceArea", "startTime", "endTime", "agreedPrice", "status", "paymentMethod",
    "paymentStatus", "paymentAmount", "paymentPaidAt", "cashReceiptStatus", "cashConfirmedAt",
    "beforeImages", "afterImages", "createdAt",
  ]);
  const transcript = messages.map((message) => pick(message, ["_id", "sender", "text", "imageUrl", "createdAt"]));
  const digest = createHash("sha256").update(JSON.stringify({ booking: details, messages: transcript })).digest("hex");
  return { capturedAt: new Date(), booking: details, messages: transcript, digest };
};

export const syncBookingDispute = async (bookingId, participants = []) => {
  if (!bookingId) return;
  const active = await Complaint.exists({ booking: bookingId, status: { $in: UNRESOLVED } });
  await Booking.updateOne({ _id: bookingId }, { $set: {
    hasActiveDispute: Boolean(active), payoutStatus: active ? "held" : "available",
  } });
  if (participants.length) {
    try { emitToUsers(participants, "booking:updated", { bookingId: String(bookingId), hasActiveDispute: Boolean(active), payoutStatus: active ? "held" : "available" }); }
    catch (error) { console.error("Booking dispute realtime update failed.", error.message); }
  }
};

export const flagRepeatOffender = async (userId) => {
  if (!userId) return;
  const filter = { againstUser: userId, status: { $in: UNRESOLVED } };
  const [unresolved, safety] = await Promise.all([
    Complaint.countDocuments(filter),
    Complaint.exists({ ...filter, priority: "CRITICAL", category: { $in: ["safety", "harassment", "behavior"] } }),
  ]);
  if (unresolved < 3 && !safety) return;
  await User.updateOne({ _id: userId, underReview: { $ne: true } }, { $set: {
    underReview: true,
    underReviewReason: safety ? "Critical safety report" : "Three or more unresolved complaints",
  } });
};

export const caseRole = (complaint, user) => {
  if (!user) return null;
  if (user.role === "admin") return "admin";
  if (id(complaint.complainant) === id(user._id || user.id)) return "complainant";
  if (id(complaint.againstUser) === id(user._id || user.id)) return "reported";
  return null;
};

export const visibleMessages = (complaint, user) => (complaint.messages || []).filter((message) =>
  user.role === "admin" || message.channel !== "internal" && message.channel === caseRole(complaint, user)
);

export const presentCase = (complaint, user) => {
  const result = typeof complaint.toObject === "function" ? complaint.toObject() : { ...complaint };
  if (user?.role !== "admin") {
    delete result.evidenceSnapshot;
    if (caseRole(complaint, user) !== "complainant") delete result.evidence;
    result.enforcements = (complaint.enforcements || []).filter((entry) =>
      id(entry.target) === id(user?._id || user?.id)
    );
  }
  result.messages = visibleMessages(complaint, user);
  return result;
};

export const evidenceFiles = (complaint) => [
  ...(complaint.evidence || []),
  ...(complaint.messages || []).flatMap((message) => message.attachments || []),
];

export const casePath = (role, complaintId) => `/${role}/complaints?case=${complaintId}`;

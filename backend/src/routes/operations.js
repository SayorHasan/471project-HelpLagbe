import { requireAccess, can } from "../utils/adminAccess.js";
import { Router } from "express";
import mongoose from "mongoose";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import AdminAuditLog from "../models/AdminAuditLog.js";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import ServiceRequest from "../models/ServiceRequest.js";
import Complaint from "../models/Complaint.js";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import { loginLimiter } from "../middleware/rateLimiters.js";
import { writeAdminAuditLog } from "../utils/adminAudit.js";
import { Config, invalidateCatalogue, refreshCatalogue } from "../services/catalogue.js";
import { setUserSuspension } from "../controllers/adminController.js";
import { notifyAllAdmins } from "../utils/adminAlerts.js";
import { emitToRooms } from "../realtime.js";

const router = Router();
const suspensionReasonLabels = {
  policy_violation: "Policy violation",
  safety_concern: "Safety concern",
  fraud_or_misrepresentation: "Fraud or misrepresentation",
  repeated_complaints: "Repeated complaints",
  other: "Other",
};

const latestSuspension = (account) =>
  [...(account.lifecycleHistory || [])]
    .reverse()
    .find((entry) => ["suspended", "reactivated"].includes(entry.action));

const presentAppealContext = (account) => {
  const suspension = latestSuspension(account);
  return {
    ...account,
    appeal: {
      ...account.appeal,
      suspensionReasonCode: account.appeal.suspensionReasonCode ||
        (suspension?.action === "suspended" ? suspension.reasonCode : null) ||
        "other",
      suspensionReason: account.appeal.suspensionReason ||
        (suspension?.action === "suspended" ? suspension.reason : null) ||
        "No suspension reason was recorded.",
    },
  };
};

export const submitSuspensionAppeal = async (
  req,
  res,
  { notifyAdmins = notifyAllAdmins, notifyWorkspace = emitToRooms } = {}
) => {
  const { email, password, message } = req.body || {};
  if (![email, password, message].every(
    (value) => typeof value === "string" && value.trim() && value.length <= 1000
  )) {
    return res.status(400).json({
      message: "Enter login details and up to 1,000 characters.",
    });
  }

  const account = await User.findOne({
    email: email.trim().toLowerCase(),
    role: { $in: ["customer", "provider"] },
    isActive: false,
  }).select("+password +appeal");
  if (!account || !await bcrypt.compare(password, account.password)) {
    return res.sendStatus(401);
  }

  const suspension = latestSuspension(account);
  const suspensionReasonCode = suspension?.action === "suspended"
    ? suspension.reasonCode || "other"
    : "other";
  const suspensionReason = suspension?.action === "suspended"
    ? suspension.reason || "No suspension reason was recorded."
    : "No suspension reason was recorded.";
  const appeal = {
    message: message.trim(),
    submittedAt: new Date(),
    suspensionReasonCode,
    suspensionReason,
  };
  const result = await User.updateOne(
    { _id: account._id, isActive: false, appeal: null },
    { $set: { appeal } }
  );
  if (!result.modifiedCount) {
    return res.status(409).json({
      message: "An appeal was already submitted for this suspension.",
    });
  }

  const notificationMessage =
    `${account.name} (${account.role}, ${account.email}) appealed. ` +
    `Suspension: ${suspensionReasonLabels[suspensionReasonCode] || suspensionReasonCode}. ` +
    `Reason: ${suspensionReason}. Appeal: ${appeal.message}`;
  let notifications;
  try {
    notifications = await notifyAdmins({
      type: "admin-suspension-appeal",
      title: "Suspension appeal submitted",
      message: notificationMessage.slice(0, 2000),
      targetPath: "/admin/dashboard",
    }, { permission: "providers" });
  } catch (error) {
    console.error("Suspension appeal saved, but admin notification failed.", {
      userId: account._id.toString(),
      error: error.message,
    });
    return res.status(503).json({
      message: "Your appeal was saved, but admins could not be notified. Please contact support.",
    });
  }

  if (!notifications.length) {
    console.error("Suspension appeal saved without an eligible admin recipient.", {
      userId: account._id.toString(),
    });
    return res.status(503).json({
      message: "Your appeal was saved, but no eligible admin could be notified. Please contact support.",
    });
  }

  try {
    notifyWorkspace(["role:admin"], "admin:workspace-updated", {});
  } catch (error) {
    console.error("Admin workspace refresh failed after a suspension appeal.", {
      userId: account._id.toString(),
      error: error.message,
    });
  }

  return res.json({ message: "Appeal sent for admin review." });
};

router.get("/catalogue", async (_, res) => {
  const config = await refreshCatalogue();
  res.set("Cache-Control", "no-store").json({
    areas: config.areas.filter(a => !config.archivedAreas.includes(a)),
    categories: config.categories.filter(c => !config.archivedCategories.includes(c)),
    maintenance:!!config.maintenance, instantEnabled:config.instantEnabled !== false, couponsEnabled:config.couponsEnabled !== false,
    announcement: config.announcement || "",
  });
});

router.post("/appeal", loginLimiter, (req, res) => submitSuspensionAppeal(req, res));

router.use(protect, authorizeRoles("admin"), rateLimit({ windowMs:60000, limit:90, keyGenerator:req => String(req.user._id) }));
const audit = (req, action, targetId, reason) => writeAdminAuditLog({
  actorId: req.user._id, action, targetId, targetType: "operations", reason,
});

router.patch("/controls", requireAccess("controls"), async (req, res) => {
  const { kind, value, archive, version } = req.body || {};
  const config = await refreshCatalogue();
  if (typeof value !== "string" || typeof archive !== "boolean" && archive !== undefined || version !== config.version)
    return res.status(409).json({ message: "Reload the dashboard to see current settings." });
  const name = value.trim();
  let change;
  if (kind === "announcement" && name.length <= 500) change = { $set: { announcement: name } };
  else if (["areas","categories"].includes(kind) && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} &().'-]{0,59}$/u.test(name)) {
    if (["__proto__","constructor","prototype"].includes(name)) return res.sendStatus(400);
    const known = config[kind].find(v => v.toLowerCase() === name.toLowerCase());
    const key = kind === "areas" ? "archivedAreas" : "archivedCategories";
    if (known && known !== name || !known && archive || archive && config[kind].length - config[key].length <= 1)
      return res.status(400).json({ message: "Check the name and keep at least one active option." });
    change = !known ? { $addToSet: { [kind]: name } } : { [archive ? "$addToSet" : "$pull"]: { [key]: name } };
  } else return res.status(400).json({ message: "Check the name or announcement length." });
  const updated = await Config.updateOne({ _id: config._id, version }, { ...change, $inc: { version: 1 } });
  invalidateCatalogue();
  if (!updated.modifiedCount) return res.status(409).json({ message: "Settings changed. Reload to review." });
  await audit(req, "marketplace." + kind, config._id, (archive ? "Archived " : "Published ") + (name || "announcement removal"));
  res.json(await refreshCatalogue());
});

router.patch("/appeals/:userId", requireAccess("providers"), async (req, res) => {
  const { reason, approve } = req.body || {};
  const id = req.params.userId;
  if (!mongoose.isObjectIdOrHexString(id) || typeof reason !== "string" || reason.trim().length < 10 ||
      reason.length > 500 || typeof approve !== "boolean") return res.status(400).json({ message: "Provide a reason of 10–500 characters." });
  const filter = { _id: id, role: { $in: ["customer", "provider"] }, isActive: false, "appeal.submittedAt": { $exists: true }, "appeal.decision": null };
  if (approve) {
    if (!await User.exists(filter)) return res.sendStatus(409);
    req.body = { suspended: false, reason };
    req.appealReview = true;
    return setUserSuspension(req,res);
  }
  const result = await User.updateOne(filter, { $set: { "appeal.decision": reason.trim(), "appeal.decidedAt": new Date() } });
  if (!result.modifiedCount) return res.sendStatus(409);
  await audit(req, "appeal.declined", id, reason);
  res.sendStatus(204);
});

const dateKey = field => ({ $dateToString: { date: "$" + field, format: "%Y-%m-%d", timezone: "Asia/Dhaka" } });
router.get("/dashboard", async (req,res) => {
  const days = Number(req.query.days || 30);
  if (![7,30,90].includes(days)) return res.sendStatus(400);
  const since = new Date(Date.now() - days * 86400000);
  const recent = { createdAt: { $gte: since } };
  const tally = field => ServiceRequest.aggregate([{ $match: recent },
    { $group: { _id: "$" + field, count: { $sum: 1 } } }, { $sort: { count: -1 } }]);
  const [growth, demand, popular, cancellations, money, deadlines, appeals, flags, coverage] = await Promise.all([
    User.aggregate([{ $match: recent }, { $group: { _id: "$role", count: { $sum: 1 } } }]),
    tally("area"), tally("category"),
    Booking.aggregate([{ $match: { status:"cancelled", cancelledAt:{ $gte:since } } },
      { $group: { _id:dateKey("cancelledAt"), count:{ $sum:1 } } }, { $sort:{ _id:1 } }]),
    Booking.aggregate([{ $match: { paymentStatus:"paid", paymentPaidAt:{ $gte:since } } },
      { $group: { _id:null, gross:{ $sum:{ $ifNull:["$paymentAmount","$agreedPrice"] } },
        refunded:{ $sum:{ $cond:[{ $eq:["$refund.status","refunded"] },{ $ifNull:["$paymentAmount","$agreedPrice"] },0] } },
        commission:{ $sum:{ $ifNull:["$payout.commission",0] } } } }]),
    Complaint.find({ status:{ $in:["open","in-review"] } }).sort({slaDueAt:1}).limit(10).select("subject slaDueAt status").lean(),
    User.find({ isActive:false, role:{ $in:["customer","provider"] }, "appeal.submittedAt":{ $exists:true }, "appeal.decision":null })
      .select("name email role lifecycleHistory +appeal").sort({"appeal.submittedAt":1}).limit(20).lean(),
    Booking.aggregate([{ $match:{ status:"cancelled", cancelledAt:{ $gte:since }, cancelledBy:{ $ne:null } } },
      { $group:{ _id:"$cancelledBy", count:{ $sum:1 } } }, { $match:{ count:{ $gte:3 } } }, { $sort:{count:-1} }, { $limit:20 },
      { $lookup:{ from:User.collection.name, localField:"_id", foreignField:"_id", as:"person" } },
      { $project:{ count:1, name:{ $first:"$person.name" } } }]),
    User.aggregate([{ $match:{ role:"provider", providerVerification:"approved", isActive:true } },
      { $unwind:"$serviceAreas" }, { $group:{ _id:"$serviceAreas", count:{ $sum:1 } } }]),
  ]);
  res.json({ growth, demand, popular, cancellations, coverage,
    money: can(req.user,"finance") ? money[0] || {} : null,
    deadlines: can(req.user,"cases") ? deadlines : [],
    appeals: can(req.user,"providers") ? appeals.map(presentAppealContext) : [],
    flags: can(req.user,"users") ? flags : [],
    config: can(req.user,"controls") ? await refreshCatalogue() : null });
});

// A statement check records evidence in the audit trail without changing settlement state.
router.post("/payments/:id/check", requireAccess("finance"), async (req,res) => {
  const { amount, reference } = req.body || {};
  if (!mongoose.isObjectIdOrHexString(req.params.id) || !Number.isFinite(amount) || amount < 0 ||
      !Number.isSafeInteger(Math.round(amount * 100)) || Math.abs(amount*100-Math.round(amount*100)) > 0.00001 ||
      typeof reference !== "string" || !reference.trim() || reference.length > 120)
    return res.status(400).json({ message:"Enter the statement reference and amount in taka." });
  const payment = await Booking.findById(req.params.id)
    .select("paymentMethod paymentStatus paymentAmount stripePaymentIntentId stripeCheckoutSessionId localTransaction").lean();
  if (!payment || payment.paymentStatus !== "paid" || payment.paymentMethod === "cash")
    return res.status(409).json({message:"Only paid online bookings can be checked against statements."});
  const expected = payment.paymentMethod === "sslcommerz" ? [payment.localTransaction] :
    [payment.stripePaymentIntentId,payment.stripeCheckoutSessionId];
  const matched = expected.includes(reference.trim()) && payment.paymentAmount != null &&
    Math.round(payment.paymentAmount*100) === Math.round(amount*100);
  const reason = matched ? "Statement matched" : "Statement discrepancy";
  await writeAdminAuditLog({ actorId:req.user._id, action:"payment.reconciled", targetId:payment._id,
    targetType:"booking", reason, metadata:{ amount, reference:reference.trim(), matched } });
  res.json({ reason });
});

router.get("/payments", requireAccess("finance"), async (req,res) => {
  const page = Number(req.query.page || 1);
  const q = String(req.query.q || "").trim();
  if (!Number.isInteger(page) || page < 1 || page > 10000 || q.length > 120) return res.sendStatus(400);
  const filter = { paymentStatus:{ $in:["paid","pending"] } };
  if (q) filter.$or = [{ stripePaymentIntentId:q }, { localTransaction:q }, { stripeCheckoutSessionId:q },
    ...(mongoose.isObjectIdOrHexString(q) ? [{_id:q}] : [])];
  const rows = await Booking.find(filter).sort({updatedAt:-1,_id:-1}).skip((page-1)*15).limit(16)
    .select("jobTitle paymentStatus paymentAmount paymentMethod paymentPaidAt agreedPrice cashReceiptStatus stripePaymentIntentId stripeCheckoutSessionId localTransaction refund +payout updatedAt").lean();
  const checks = await AdminAuditLog.aggregate([
    { $match:{targetType:"booking",targetId:{$in:rows.map(row => row._id)},action:"payment.reconciled"} },
    { $sort:{timestamp:-1,_id:-1} }, { $group:{_id:"$targetId",reason:{$first:"$reason"}} },
  ]);
  res.json({ more:rows.length > 15, rows:rows.slice(0,15).map(b => {
    const reference = b.paymentMethod === "sslcommerz" ? b.localTransaction : b.stripePaymentIntentId || b.stripeCheckoutSessionId;
    const check = b.paymentStatus !== "paid" ? "Pending" : b.paymentAmount == null || Math.round(b.paymentAmount*100) !== Math.round(b.agreedPrice*100)
      ? "Check amount" : (b.paymentMethod === "cash" ? b.cashReceiptStatus !== "received" : !reference)
        ? "Check reference" : "Matched";
    return { id:b._id, statement:checks.find(c => c._id.equals(b._id))?.reason, job:b.jobTitle, method:b.paymentMethod, at:b.paymentPaidAt || b.updatedAt, reference, check,
      paid:b.paymentAmount, agreed:b.agreedPrice, refund:b.refund?.status, payout:b.payout?.status };
  }) });
});
export default router;

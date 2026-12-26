import { randomBytes } from "node:crypto";
import Booking from "../models/Booking.js";
import { getClientOrigin } from "../utils/clientOrigin.js";
import { emitToUsers } from "../realtime.js";
import { buildPaymentUpdate } from "../utils/paymentNotifications.js";

function config() {
  const { SSLCOMMERZ_STORE_ID: store_id, SSLCOMMERZ_STORE_PASSWORD: store_passwd,
    SSLCOMMERZ_PUBLIC_URL: callback, SSLCOMMERZ_LIVE } = process.env;
  if (!store_id || !store_passwd || !callback || !getClientOrigin()) return null;
  const url = new URL(callback);
  if (url.protocol !== "https:") return null;
  const host = SSLCOMMERZ_LIVE === "true" ? "securepay" : "sandbox";
  return { credentials: { store_id, store_passwd }, base: "https://" + host + ".sslcommerz.com",
    callback: url.origin + "/api/payments/local/return" };
}

export const available = () => Boolean(config());

const options = () => ({ signal: AbortSignal.timeout(15000), redirect: "error" });
async function lookup(path, params) {
  const { base, credentials } = config();
  const query = new URLSearchParams({ ...credentials, ...params, format: "json", v: "1" });
  const response = await fetch(base + "/validator/api/" + path + ".php?" + query, options());
  if (!response.ok) throw new Error("Gateway lookup failed");
  return response.json();
}

export async function startLocal(req, res) {
  const settings = config();
  if (!settings) return res.status(503).json({ message: "Local checkout is not configured." });
  if (!req.user.phone || !req.user.email)
    return res.status(400).json({ message: "Save your phone and email before checkout." });
  const pending = await Booking.findOne({ _id: req.params.bookingId, customer: req.user._id,
    paymentStatus: "pending", paymentMethod: "sslcommerz" }).select("+localCheckoutUrl");
  if (pending?.localCheckoutUrl && new URL(pending.localCheckoutUrl).origin === settings.base)
    return res.json({ checkoutUrl: pending.localCheckoutUrl,
      payment: { paymentStatus: "pending", paymentMethod: "sslcommerz" } });
  const tran_id = randomBytes(15).toString("hex");
  const job = await Booking.findOneAndUpdate({
    _id: req.params.bookingId, customer: req.user._id, status: "completed",
    paymentStatus: "unpaid", stripePaymentAttemptId: null, stripeCheckoutSessionId: null, localTransaction: null,
  }, { $set: { localTransaction: tran_id, paymentStatus: "pending", paymentMethod: "sslcommerz",
    cashReceiptStatus: null, cashConfirmedAt: null } }, { returnDocument: "after" });
  if (!job) return res.status(409).json({ message: "Check the current payment status first." });
  const { callback, base, credentials } = settings;
  try {
    const address = job.serviceAddress || job.serviceArea || "Dhaka";
    const response = await fetch(base + "/gwprocess/v4/api.php", {
      ...options(), method: "POST", body: new URLSearchParams({
        ...credentials, tran_id, total_amount: job.agreedPrice.toFixed(2), currency: "BDT",
        success_url: callback, cancel_url: callback, fail_url: callback, ipn_url: callback + "/ipn",
        cus_name: req.user.name, cus_email: req.user.email, cus_phone: req.user.phone,
        cus_add1: address, cus_city: "Dhaka", cus_country: "Bangladesh",
        shipping_method: "NO", product_name: job.jobCategory || "Home service",
        product_category: "Services", product_profile: "non-physical-goods", num_of_item: "1",
      }),
    });
    const data = await response.json();
    if (!response.ok || data.status !== "SUCCESS" || !data.sessionkey || new URL(data.GatewayPageURL).origin !== base)
      throw new Error("No valid checkout URL");
    const saved = await Booking.updateOne({ _id: job._id, localTransaction: tran_id, paymentStatus: "pending" },
      { $set: { localSession: data.sessionkey, localCheckoutUrl: data.GatewayPageURL } });
    if (!saved.matchedCount) return res.status(409).json({ message: "Refresh the booking status." });
    return res.json({ checkoutUrl: data.GatewayPageURL,
      payment: { paymentMethod: "sslcommerz", paymentStatus: "pending" } });
  } catch {
    // No hosted URL was delivered to the customer.
    await release(job);
    return res.status(502).json({ message: "Could not open local checkout. Please try again." });
  }
}

function release(job) {
  return Booking.findOneAndUpdate({ _id: job._id, localTransaction: job.localTransaction, paymentStatus: "pending" },
    { $unset: { localTransaction: 1, localSession: 1, localCheckoutUrl: 1 }, $set: { paymentMethod: null, paymentStatus: "unpaid" } },
    { returnDocument: "after" });
}

export async function reconcileLocal(job) {
  if (job.paymentStatus !== "pending" || !job.localTransaction) return job;
  const tran_id = job.localTransaction;
  const session = await Booking.findById(job._id).select("+localSession");
  if (!session?.localSession) return job;
  const paid = await lookup("merchantTransIDvalidationAPI", { sessionkey: session.localSession });
  if (paid.tran_id !== tran_id || paid.sessionkey !== session.localSession)
    throw new Error("Mismatched local session");
  if (["CANCELLED", "FAILED", "EXPIRED"].includes(paid.status))
    return await release(job) || Booking.findById(job._id);
  if (!["VALID", "VALIDATED"].includes(paid.status)) return job;
  if (!paid.val_id) throw new Error("Missing validation ID");
  const proof = await lookup("validationserverAPI", { val_id: paid.val_id });
  if (!["VALID", "VALIDATED"].includes(proof.status) || proof.tran_id !== tran_id ||
      proof.val_id !== paid.val_id || proof.currency !== "BDT" || Number(proof.amount) !== job.agreedPrice ||
      String(proof.risk_level) === "1") throw new Error("Local payment needs review");
  const updated = await Booking.findOneAndUpdate({
    _id: job._id, localTransaction: tran_id, status: "completed", paymentStatus: "pending",
    paymentMethod: "sslcommerz", agreedPrice: job.agreedPrice,
  }, { $unset: { localSession: 1, localCheckoutUrl: 1 }, $set: { paymentStatus: "paid", paymentPaidAt: new Date(), paymentAmount: job.agreedPrice,
    localChannel: String(proof.card_type || "SSLCOMMERZ").slice(0, 80) } }, { returnDocument: "after" });
  if (!updated) return Booking.findById(job._id);
  try {
    emitToUsers([job.customer, job.provider], "booking:updated", buildPaymentUpdate(updated, "local-paid"));
  } catch { console.error("Local payment refresh failed"); }
  return updated;
}

export async function localReturn(req, res) {
  const id = req.body?.tran_id;
  if (typeof id !== "string" || !/^[a-f0-9]{30}$/.test(id)) return res.sendStatus(400);
  const job = await Booking.findOne({ localTransaction: id });
  if (!job) return res.sendStatus(404);
  const ipn = req.path.endsWith("/ipn");
  try {
    const result = await reconcileLocal(job);
    if (ipn) return res.sendStatus(result.paymentStatus === "pending" ? 503 : 200);
  } catch {
    if (ipn) return res.sendStatus(503);
  }
  return res.redirect(303, getClientOrigin() + "/customer/bookings/" + job.id + "/payment");
}

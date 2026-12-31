import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import Booking from "../models/Booking.js";
import PaymentNoticeState from "../models/PaymentNoticeState.js";
import { emitToUsers } from "../realtime.js";
import { buildPaymentUpdate, currentPaymentAction } from "../utils/paymentNotifications.js";
import { getClientOrigin } from "../utils/clientOrigin.js";
import { getPaymentMethod, isCashPending, cashDecisionFields } from "../utils/paymentState.js";
import {
  testKey, createCheckoutSession, retrieveCheckoutSession, expireCheckoutSession,
  assertMatchingSession, isVerifiedPaid, constructStripeWebhookEvent,
} from "../services/stripeCheckoutService.js";

import { reconcileLocal } from "../services/localCheckout.js";

const paymentView = (booking) => ({
  paymentStatus: booking.paymentStatus || "unpaid",
  paymentMethod: getPaymentMethod(booking),
  cashReceiptStatus: booking.cashReceiptStatus || null,
  cashConfirmedAt: booking.cashConfirmedAt || null,
  paymentPaidAt: booking.paymentPaidAt || null,
  paymentAmount: booking.paymentAmount ?? null,
<<<<<<< HEAD
  localChannel: booking.localChannel,
=======
  hasActiveDispute: Boolean(booking.hasActiveDispute),
  payoutStatus: booking.payoutStatus || "available",
>>>>>>> 777ea14 (admin fix)
});

async function loadBooking(req, res) {
  const { bookingId } = req.params;
  if (!mongoose.isValidObjectId(bookingId)) {
    res.status(400).json({ success: false, message: "Invalid booking ID." });
    return null;
  }
  const booking = await Booking.findOne({
    _id: bookingId, [req.user.role]: req.user._id,
  });
  if (!booking) {
    res.status(404).json({ success: false, message: "Booking not found." });
    return null;
  }
  return booking;
}

function respond(res, booking, checkoutUrl) {
  const body = { success: true, payment: paymentView(booking) };
  if (checkoutUrl) body.checkoutUrl = checkoutUrl;
  return res.json(body);
}

// Payment updates must not fail after the database has already been committed.
function notifyPayment(booking, action) {
  try {
    emitToUsers([booking.customer, booking.provider], "booking:updated",
      buildPaymentUpdate(booking, action));
  } catch (error) {
    console.error("Payment notification delivery failed:", error.message);
  }
}

export async function stripeWebhook(req, res) {
  if (!process.env.STRIPE_WEBHOOK_SECRET?.trim()) {
    return res.status(503).json({
      success: false,
      message: "Stripe webhook verification is not configured.",
    });
  }

  let event;
  try {
    if (!Buffer.isBuffer(req.rawBody)) {
      return res.status(400).json({
        success: false,
        message: "A raw Stripe webhook payload is required.",
      });
    }
    const signature = req.get("stripe-signature");
    if (!signature) {
      return res.status(400).json({
        success: false,
        message: "Stripe signature is required.",
      });
    }
    event = constructStripeWebhookEvent(req.rawBody, signature);
  } catch (error) {
    console.warn("Stripe webhook signature verification failed:", error.message);
    return res.status(400).json({
      success: false,
      message: "Invalid Stripe webhook signature.",
    });
  }

  if (
    ![
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
    ].includes(event.type)
  ) {
    return res.status(200).json({ success: true, received: true });
  }

  try {
    const session = event.data.object;
    const booking = await Booking.findOne({
      stripeCheckoutSessionId: session.id,
    });
    if (!booking) {
      return res.status(200).json({
        success: true,
        received: true,
        ignored: true,
      });
    }

    let verifiedPaid;
    try {
      verifiedPaid = isVerifiedPaid(session, booking);
    } catch (error) {
      console.warn("Stripe webhook session did not match a booking:", error.message);
      return res.status(200).json({
        success: true,
        received: true,
        ignored: true,
      });
    }
    if (
      booking.status !== "completed" ||
      booking.paymentMethod !== "card" ||
      !verifiedPaid
    ) {
      return res.status(200).json({
        success: true,
        received: true,
        ignored: true,
      });
    }

    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id || null;
    const paidBooking = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        status: "completed",
        paymentMethod: "card",
        paymentStatus: { $ne: "paid" },
        stripeCheckoutSessionId: session.id,
        stripePaymentAttemptId: booking.stripePaymentAttemptId,
      },
      {
        $set: {
          paymentStatus: "paid",
          paymentPaidAt: new Date(),
          paymentAmount: session.amount_total / 100,
          stripePaymentIntentId: paymentIntentId,
        },
      },
      { returnDocument: "after" }
    );
    if (paidBooking) notifyPayment(paidBooking, "card-paid");

    return res.status(200).json({ success: true, received: true });
  } catch (error) {
    console.error("Stripe webhook processing failed:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to process the Stripe webhook.",
    });
  }
}

// Both participants can reconcile the saved session against Stripe.
// This also recovers a payment if the customer did not return from Checkout.
async function reconcile(booking) {
  if (booking.paymentStatus === "paid" || !booking.stripeCheckoutSessionId) {
    return { booking, session: null };
  }
  const session = await retrieveCheckoutSession(booking.stripeCheckoutSessionId);
  assertMatchingSession(session, booking);

  // Updates are restricted to the same saved session; repeat calls are safe.
  const filter = {
    _id: booking._id,
    stripeCheckoutSessionId: session.id,
    paymentStatus: { $ne: "paid" },
  };

  if (isVerifiedPaid(session, booking)) {
    const paidBooking = await Booking.findOneAndUpdate(filter, {
      $set: {
        paymentStatus: "paid",
        paymentMethod: "card",
        paymentPaidAt: new Date(),
        paymentAmount: session.amount_total / 100,
        stripePaymentIntentId: session.payment_intent || null,
      },
    }, { returnDocument: "after" });
    // Only the call that actually changed the state sends a receipt.
    if (paidBooking) notifyPayment(paidBooking, "card-paid");
    booking = paidBooking || await Booking.findById(booking._id);
  } else if (session.status === "expired") {
    booking = await Booking.findOneAndUpdate(filter, {
      $set: {
        paymentStatus: "unpaid",
        paymentMethod: null,
        stripeCheckoutSessionId: null,
        stripePaymentAttemptId: null,
      },
    }, { returnDocument: "after" }) || await Booking.findById(booking._id);
  }
  return { booking, session };
}

// Restores the latest payment notices for this participant from real bookings.
// No payment is processed or marked paid by this read endpoint.
export async function getPaymentNotices(req, res) {
  try {
    const bookings = await Booking.find({
      [req.user.role]: req.user._id,
      status: "completed",
    }).select("jobTitle status agreedPrice paymentStatus paymentMethod paymentAmount cashReceiptStatus updatedAt")
      .sort({ updatedAt: -1 }).limit(12).lean();
    const state = await PaymentNoticeState.findById(req.user._id).lean();
    const notices = bookings.flatMap((booking) => {
      const action = currentPaymentAction(booking);
      if (!action || booking.updatedAt <= state?.clearedThrough) return [];
      const notice = buildPaymentUpdate(booking, action);
      const id = `payment:${notice.bookingId}:${action}:${notice.createdAt.getTime()}`;
      const isRead = booking.updatedAt <= state?.readThrough || Boolean(state?.readIds?.includes(id));
      return [{ ...notice, id, isRead }];
    }).slice(0, 8);
    return res.json({ success: true, notices });
  } catch (error) {
    console.error("Payment notices:", error.message);
    return res.status(500).json({ success: false, message: "Could not load payment notices." });
  }
}

export async function createPaymentCheckout(req, res) {
  try {
    let booking = await loadBooking(req, res);
    if (!booking) return;
    // For the course demo, payment occurs after service completion.
    if (booking.status !== "completed") {
      return res.status(409).json({ success: false, message: "Payment is available after the job is completed." });
    }
    if (booking.paymentStatus === "paid") return respond(res, booking);
    if (isCashPending(booking)) {
      return res.status(409).json({
        success: false, message: "Wait for the provider to confirm or reject the cash payment.",
      });
    }
    testKey();
    const origin = getClientOrigin();
    if (!origin) throw new Error("Set CLIENT_URL in backend/.env.");

    if (booking.stripeCheckoutSessionId) {
      const result = await reconcile(booking);
      booking = result.booking;
      if (booking.paymentStatus === "paid") return respond(res, booking);
      if (result.session?.status === "open" && result.session.url) {
        return respond(res, booking, result.session.url);
      }
      if (booking.stripeCheckoutSessionId) {
        return res.status(409).json({ success: false, message: "The existing payment is still processing. Refresh its status." });
      }
    }

    // Atomically allocate one attempt per booking. Concurrent requests reuse
    // its ID, which is also Stripe's idempotency key.
    const allocated = await Booking.findOneAndUpdate({
      _id: booking._id,
      customer: req.user._id,
      status: "completed",
      paymentStatus: { $ne: "paid" },
      localTransaction: null,
      stripeCheckoutSessionId: null,
      stripePaymentAttemptId: null,
      $or: [{ paymentStatus: { $ne: "pending" } }, { paymentMethod: { $ne: "cash" } }],
    }, { $set: {
      paymentStatus: "pending",
      paymentMethod: "card",
      cashReceiptStatus: null,
      cashConfirmedAt: null,
      stripePaymentAttemptId: randomUUID(),
    } }, { returnDocument: "after" });
    booking = allocated || await Booking.findById(booking._id);
    if (booking.paymentStatus === "paid") return respond(res, booking);
    if (isCashPending(booking)) {
      return res.status(409).json({
        success: false, message: "A cash payment is already awaiting confirmation.",
      });
    }
    if (booking.stripeCheckoutSessionId) {
      const result = await reconcile(booking);
      if (result.booking.paymentStatus === "paid") return respond(res, result.booking);
      if (result.session?.status === "open" && result.session.url) {
        return respond(res, result.booking, result.session.url);
      }
      return res.status(409).json({ success: false, message: "Refresh payment status and try again." });
    }

    if (!booking.stripePaymentAttemptId || booking.status !== "completed") {
      return res.status(409).json({ success: false, message: "Could not start this payment. Please try again." });
    }
    const session = await createCheckoutSession(booking, origin);
    assertMatchingSession(session, booking);
    if (!session.id?.startsWith("cs_test_") || !session.url ||
        new URL(session.url).origin !== "https://checkout.stripe.com") {
      throw new Error("Stripe did not return a valid sandbox checkout URL.");
    }

    // Save the session before allowing the browser to visit Checkout.
    const saved = await Booking.findOneAndUpdate({
      _id: booking._id,
      stripePaymentAttemptId: booking.stripePaymentAttemptId,
      paymentStatus: "pending",
      stripeCheckoutSessionId: null,
    }, { $set: { stripeCheckoutSessionId: session.id } }, { returnDocument: "after" });
    booking = saved || await Booking.findById(booking._id);
    if (booking.paymentStatus === "paid") return respond(res, booking);
    if (booking.stripeCheckoutSessionId !== session.id) {
      return res.status(409).json({ success: false, message: "Payment state changed. Refresh and try again." });
    }
    return respond(res, booking, session.url);
  } catch (error) {
    console.error("Stripe checkout:", error.message);
    return res.status(502).json({ success: false, message: error.message || "Could not start Stripe Checkout." });
  }
}

export async function refreshPayment(req, res) {
  try {
    const booking = await loadBooking(req, res);
    if (!booking) return;
    if (booking.paymentMethod === "sslcommerz") {
      try { return respond(res, await reconcileLocal(booking)); }
      catch { return res.status(502).json({ message: "Local payment could not be verified yet." }); }
    }
    const result = await reconcile(booking);
    return respond(res, result.booking);
  } catch (error) {
    console.error("Stripe verification:", error.message);
    return res.status(502).json({ success: false, message: error.message || "Could not verify payment." });
  }
}


// The customer chooses cash after completion. Selecting cash is not proof of payment.
export async function requestCashPayment(req, res) {
  try {
    let booking = await loadBooking(req, res);
    if (!booking) return;
    if (booking.status !== "completed") {
      return res.status(409).json({ success: false, message: "Payment is available after the job is completed." });
    }
    if (booking.paymentStatus === "paid" || isCashPending(booking)) {
      return respond(res, booking);
    }

    // Before switching to cash, close any previously opened Stripe checkout.
    // A completed card payment is never converted into a cash payment.
    if (booking.stripeCheckoutSessionId) {
      let result = await reconcile(booking);
      booking = result.booking;
      if (booking.paymentStatus === "paid") return respond(res, booking);
      if (result.session?.status === "open" &&
          booking.stripeCheckoutSessionId === result.session.id) {
        try {
          await expireCheckoutSession(result.session.id);
        } catch (error) {
          // It may have completed at Stripe while the customer was switching.
          console.error("Could not expire checkout:", error.message);
        }
        result = await reconcile(booking);
        booking = result.booking;
      }
      if (booking.paymentStatus === "paid") return respond(res, booking);
      if (booking.stripeCheckoutSessionId) {
        return res.status(409).json({
          success: false, message: "The card payment is still active. Refresh its status and try again.",
        });
      }
    }

    // Atomic update prevents a cash request and a newly saved card session
    // from coexisting. Clearing the attempt also invalidates an in-flight
    // session creation before it can return a checkout URL to the customer.
    const updated = await Booking.findOneAndUpdate({
      _id: booking._id,
      customer: req.user._id,
      status: "completed",
      paymentStatus: { $ne: "paid" },
      localTransaction: null,
      stripeCheckoutSessionId: null,
      $or: [{ paymentStatus: { $ne: "pending" } }, { paymentMethod: { $ne: "cash" } }],
    }, { $set: {
      stripePaymentAttemptId: null,
      paymentMethod: "cash",
      paymentStatus: "pending",
      cashReceiptStatus: "pending",
      cashConfirmedAt: null,
      paymentPaidAt: null,
      paymentAmount: null,
    } }, { returnDocument: "after" });

    if (!updated) {
      return res.status(409).json({
        success: false, message: "A payment is already active. Refresh the booking first.",
      });
    }
    notifyPayment(updated, "cash-requested");
    return respond(res, updated);
  } catch (error) {
    console.error("Cash payment:", error.message);
    return res.status(500).json({ success: false, message: "Could not select cash payment." });
  }
}

// Only the assigned provider can acknowledge that the cash was physically received.
export async function confirmCashPayment(req, res) {
  try {
    const booking = await loadBooking(req, res);
    if (!booking) return;
    const { received } = req.body || {};
    if (typeof received !== "boolean") {
      return res.status(400).json({ success: false, message: "Select received or not received." });
    }
    if (booking.status !== "completed" || !isCashPending(booking) || booking.cashReceiptStatus !== "pending") {
      return res.status(409).json({ success: false, message: "There is no pending cash payment to confirm." });
    }

    const updated = await Booking.findOneAndUpdate({
      _id: booking._id,
      provider: req.user._id,
      status: "completed",
      paymentMethod: "cash",
      paymentStatus: "pending",
      cashReceiptStatus: "pending",
    }, { $set: cashDecisionFields(booking, received) }, { returnDocument: "after" });
    if (!updated) {
      return res.status(409).json({
        success: false, message: "Payment status has changed. Refresh the booking.",
      });
    }
    notifyPayment(updated, received ? "cash-confirmed" : "cash-rejected");
    return respond(res, updated);
  } catch (error) {
    console.error("Cash confirmation:", error.message);
    return res.status(500).json({ success: false, message: "Could not confirm cash payment." });
  }
}

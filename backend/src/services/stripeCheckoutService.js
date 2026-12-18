// Stripe-hosted Checkout: test keys only, no card data touches HelpLagbe.
import Stripe from "stripe";

const STRIPE_API = "https://api.stripe.com/v1";
export const CURRENCY = "bdt";
let stripeClient;
let stripeClientKey;

export function toMinorUnits(amount) {
  const value = Number(amount);
  const minor = Math.round(value * 100);
  if (!Number.isFinite(value) || !Number.isSafeInteger(minor) || minor <= 0) {
    throw new Error("The agreed price must be a positive amount.");
  }
  return minor;
}

export function testKey() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key?.startsWith("sk_test_")) {
    throw new Error("Configure STRIPE_SECRET_KEY with a Stripe sandbox secret key.");
  }
  return key;
}

export function constructStripeWebhookEvent(payload, signature) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    throw new Error("Configure STRIPE_WEBHOOK_SECRET to enable Stripe webhooks.");
  }

  const key = testKey();
  if (!stripeClient || stripeClientKey !== key) {
    stripeClient = new Stripe(key);
    stripeClientKey = key;
  }

  return stripeClient.webhooks.constructEvent(payload, signature, secret);
}

async function stripeRequest(path, { method = "GET", form, idempotencyKey } = {}) {
  const headers = { Authorization: `Bearer ${testKey()}` };
  if (form) headers["Content-Type"] = "application/x-www-form-urlencoded";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const response = await fetch(STRIPE_API + path, {
    method, headers, body: form, signal: AbortSignal.timeout(15000),
  });
  const data = await response.json();
  if (response.status === 401 || response.status === 403) {
    throw new Error("Stripe rejected the sandbox API key. Check backend/.env.");
  }
  if (!response.ok) {
    // Return the Stripe error message, never the credentials or request headers.
    throw new Error(data.error?.message || "Stripe request failed.");
  }
  return data;
}

export async function createCheckoutSession(booking, clientOrigin) {
  const bookingId = booking._id.toString();
  const returnUrl = `${clientOrigin}/customer/bookings/${bookingId}/payment`;
  const form = new URLSearchParams({
    mode: "payment",
    "allowed_payment_method_types[0]": "card",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": CURRENCY,
    "line_items[0][price_data][unit_amount]": String(toMinorUnits(booking.agreedPrice)),
    "line_items[0][price_data][product_data][name]": booking.jobTitle || "HelpLagbe service",
    client_reference_id: bookingId,
    "metadata[booking_id]": bookingId,
    "adaptive_pricing[enabled]": "false",
    success_url: `${returnUrl}?payment=success`,
    cancel_url: `${returnUrl}?payment=cancelled`,
  });
  return stripeRequest("/checkout/sessions", {
    method: "POST", form,
    idempotencyKey: `helplagbe-${bookingId}-${booking.stripePaymentAttemptId}`,
  });
}

export const retrieveCheckoutSession = (sessionId) =>
  stripeRequest(`/checkout/sessions/${encodeURIComponent(sessionId)}`);

// An open Checkout must be expired before switching the same booking to cash.
export const expireCheckoutSession = (sessionId) =>
  stripeRequest(`/checkout/sessions/${encodeURIComponent(sessionId)}/expire`, { method: "POST" });

// Payment status must come from Stripe, not a query parameter or the browser.
export function assertMatchingSession(session, booking) {
  if (
    !session || session.livemode !== false || session.mode !== "payment" ||
    session.client_reference_id !== booking._id.toString() ||
    session.metadata?.booking_id !== booking._id.toString() ||
    session.currency !== CURRENCY ||
    session.amount_total !== toMinorUnits(booking.agreedPrice) ||
    (booking.stripeCheckoutSessionId && session.id !== booking.stripeCheckoutSessionId)
  ) {
    throw new Error("Stripe session does not match this booking's payment.");
  }
}

export function isVerifiedPaid(session, booking) {
  assertMatchingSession(session, booking);
  return session.status === "complete" && session.payment_status === "paid";
}

import assert from "node:assert/strict";
import test from "node:test";
import Stripe from "stripe";
import Booking from "../src/models/Booking.js";
import { stripeWebhook } from "../src/controllers/paymentController.js";

test("verified Stripe webhooks mark a booking paid once", async () => {
  const previousKey = process.env.STRIPE_SECRET_KEY;
  const previousWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const originalFindOne = Booking.findOne;
  const originalFindOneAndUpdate = Booking.findOneAndUpdate;
  const originalConsoleError = console.error;
  const originalConsoleWarn = console.warn;
  process.env.STRIPE_SECRET_KEY = "sk_test_webhook";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_webhook";

  let booking = {
    _id: "booking123",
    agreedPrice: 500,
    status: "completed",
    paymentMethod: "card",
    paymentStatus: "pending",
    stripeCheckoutSessionId: "cs_test_123",
    stripePaymentAttemptId: "attempt-123",
    customer: "customer123",
    provider: "provider123",
  };
  let updates = 0;
  Booking.findOne = async () => ({ ...booking });
  Booking.findOneAndUpdate = async (_filter, update) => {
    if (booking.paymentStatus === "paid") return null;
    updates += 1;
    booking = { ...booking, ...update.$set };
    return { ...booking };
  };
  console.error = () => {};
  console.warn = () => {};

  try {
    const payload = JSON.stringify({
      id: "evt_test_paid",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_123",
          livemode: false,
          mode: "payment",
          client_reference_id: "booking123",
          metadata: { booking_id: "booking123" },
          currency: "bdt",
          amount_total: 50000,
          payment_intent: "pi_test_123",
          status: "complete",
          payment_status: "paid",
        },
      },
    });
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.STRIPE_WEBHOOK_SECRET,
    });
    const request = {
      rawBody: Buffer.from(payload),
      get: (name) => (name === "stripe-signature" ? signature : undefined),
    };
    const makeResponse = () => ({
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      },
    });

    const firstResponse = makeResponse();
    await stripeWebhook(request, firstResponse);
    const duplicateResponse = makeResponse();
    await stripeWebhook(request, duplicateResponse);

    assert.equal(firstResponse.statusCode, 200);
    assert.equal(duplicateResponse.statusCode, 200);
    assert.equal(booking.paymentStatus, "paid");
    assert.equal(booking.paymentAmount, 500);
    assert.equal(booking.stripePaymentIntentId, "pi_test_123");
    assert.ok(booking.paymentPaidAt instanceof Date);
    assert.equal(updates, 1);
  } finally {
    Booking.findOne = originalFindOne;
    Booking.findOneAndUpdate = originalFindOneAndUpdate;
    console.error = originalConsoleError;
    console.warn = originalConsoleWarn;
    if (previousKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = previousKey;
    if (previousWebhookSecret === undefined) {
      delete process.env.STRIPE_WEBHOOK_SECRET;
    } else {
      process.env.STRIPE_WEBHOOK_SECRET = previousWebhookSecret;
    }
  }
});

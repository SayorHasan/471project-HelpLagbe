import test from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import {
  assertMatchingSession,
  constructStripeWebhookEvent,
  isVerifiedPaid,
  toMinorUnits,
} from "../src/services/stripeCheckoutService.js";

const booking = { _id: "booking123", agreedPrice: 500, stripeCheckoutSessionId: "cs_test_123" };
const session = {
  id: "cs_test_123", livemode: false, mode: "payment", client_reference_id: "booking123",
  metadata: { booking_id: "booking123" }, currency: "bdt", amount_total: 50000,
  status: "complete", payment_status: "paid",
};

test("converts taka to poisha", () => {
  assert.equal(toMinorUnits(500), 50000);
  assert.equal(toMinorUnits(50.25), 5025);
  assert.throws(() => toMinorUnits(-1));
});

test("accepts only matching completed paid sessions", () => {
  assert.equal(isVerifiedPaid(session, booking), true);
  assert.equal(isVerifiedPaid({ ...session, status: "open", payment_status: "unpaid" }, booking), false);
});

test("rejects wrong booking, amount, currency and live sessions", () => {
  for (const change of [
    { client_reference_id: "other" }, { amount_total: 100 }, { currency: "usd" },
    { livemode: true }, { id: "cs_test_other" }, { metadata: {} },
  ]) {
    assert.throws(() => assertMatchingSession({ ...session, ...change }, booking));
  }
});

test("constructs Stripe webhook events only with a valid signature", () => {
  const previousKey = process.env.STRIPE_SECRET_KEY;
  const previousWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  process.env.STRIPE_SECRET_KEY = "sk_test_webhook";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_webhook";

  try {
    const payload = JSON.stringify({
      id: "evt_test_123",
      object: "event",
      type: "checkout.session.completed",
      data: { object: session },
    });
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.STRIPE_WEBHOOK_SECRET,
    });
    const event = constructStripeWebhookEvent(
      Buffer.from(payload),
      signature
    );

    assert.equal(event.id, "evt_test_123");
    assert.throws(() =>
      constructStripeWebhookEvent(Buffer.from(payload), "invalid-signature")
    );
  } finally {
    if (previousKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = previousKey;
    if (previousWebhookSecret === undefined) {
      delete process.env.STRIPE_WEBHOOK_SECRET;
    } else {
      process.env.STRIPE_WEBHOOK_SECRET = previousWebhookSecret;
    }
  }
});

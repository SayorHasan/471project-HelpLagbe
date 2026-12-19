import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import Notification from "../src/models/Notification.js";
import { buildCounterOfferAlert } from "../src/utils/counterOfferAlerts.js";
import { buildEmailHtml } from "../src/utils/emailTemplates.js";

const ids = () => ({
  requestId: new mongoose.Types.ObjectId(),
  quotationId: new mongoose.Types.ObjectId(),
  customerId: new mongoose.Types.ObjectId(),
  providerId: new mongoose.Types.ObjectId(),
  clientOrigin: "http://localhost:5173",
});

test("customer counter-offer goes to the provider with the provider quotation link", () => {
  const base = ids();
  const alert = buildCounterOfferAlert({
    ...base, senderRole: "customer", senderName: "Rina", price: 900,
  });

  assert.equal(alert.recipientId, base.providerId);
  assert.equal(
    alert.targetPath,
    `/provider/quotations?requestId=${base.requestId}&quotationId=${base.quotationId}`
  );
  assert.equal(alert.message, "Rina submitted a counter-offer of ৳900.");
  assert.equal(alert.email.message, alert.message);
  assert.deepEqual(alert.email.details, [
    { label: "From", value: "Rina" },
    { label: "Proposed price", value: "BDT 900" },
  ]);
  assert.equal(alert.email.actionUrl, `http://localhost:5173${alert.targetPath}`);
});

test("provider counter-offer goes to the customer, never back to the provider", () => {
  const base = ids();
  const alert = buildCounterOfferAlert({
    ...base, senderRole: "provider", senderName: "Karim", price: 1100,
  });

  assert.equal(alert.recipientId, base.customerId);
  assert.notEqual(alert.recipientId, base.providerId);
  assert.equal(alert.targetPath, `/customer/requests/${base.requestId}/quotations`);
  assert.match(alert.message, /^Karim submitted a counter-offer of ৳1100\./);
});

test("revised offers are worded as revised and omit the link without a frontend URL", () => {
  const alert = buildCounterOfferAlert({
    ...ids(), clientOrigin: undefined, senderRole: "provider", price: 800, isRevision: true,
  });

  assert.match(alert.message, /^The provider submitted a revised counter-offer of ৳800\./);
  assert.equal(alert.email.actionUrl, "");
  assert.match(buildEmailHtml(alert.email), /Open HelpLagbe to view or respond/);
});

test("email renders the quotation link, and the notification type validates", async () => {
  const base = ids();
  const alert = buildCounterOfferAlert({ ...base, senderRole: "customer", price: 500 });
  assert.match(buildEmailHtml(alert.email), /<a href="http:\/\/localhost:5173\/provider\/quotations\?requestId=/);

  const notification = new Notification({
    recipient: alert.recipientId,
    type: "quotation-counteroffer",
    title: alert.title,
    message: alert.message,
    requestId: base.requestId,
    quotationId: base.quotationId,
    targetPath: alert.targetPath,
  });
  await assert.doesNotReject(() => notification.validate());
});

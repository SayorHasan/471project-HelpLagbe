import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import Notification from "../src/models/Notification.js";
import { buildCancellationNotification } from "../src/utils/bookingCancellation.js";

const makeBooking = () => ({
  _id: new mongoose.Types.ObjectId(),
  customer: new mongoose.Types.ObjectId(),
  provider: new mongoose.Types.ObjectId(),
  jobTitle: "Fix kitchen tap",
  cancellationReason: "The schedule no longer works",
});

test("customer cancellation notifies the provider with a link to the provider booking", () => {
  const booking = makeBooking();
  const entry = buildCancellationNotification({
    booking,
    cancelledByRole: "customer",
    cancelledByName: "Rina",
  });

  assert.equal(entry.recipientId, booking.provider);
  assert.equal(entry.type, "booking-cancelled");
  assert.equal(entry.targetPath, `/provider/bookings/${booking._id}`);
  assert.match(entry.message, /Rina cancelled "Fix kitchen tap"/);
  assert.match(entry.message, /The schedule no longer works/);
});

test("provider cancellation notifies the customer with a link to the customer booking", () => {
  const booking = makeBooking();
  const entry = buildCancellationNotification({
    booking,
    cancelledByRole: "provider",
  });

  assert.equal(entry.recipientId, booking.customer);
  assert.equal(entry.targetPath, `/customer/bookings/${booking._id}`);
  assert.match(entry.message, /^The professional cancelled/);
});

test("the notification model accepts the booking-cancelled type", async () => {
  const booking = makeBooking();
  const entry = buildCancellationNotification({
    booking,
    cancelledByRole: "customer",
  });
  const notification = new Notification({
    recipient: entry.recipientId,
    type: entry.type,
    title: entry.title,
    message: entry.message,
    targetPath: entry.targetPath,
  });

  await assert.doesNotReject(() => notification.validate());
});

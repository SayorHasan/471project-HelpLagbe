import assert from "node:assert/strict";
import test from "node:test";
import Booking from "../src/models/Booking.js";
import Notification from "../src/models/Notification.js";
import PaymentNoticeState from "../src/models/PaymentNoticeState.js";
import { getPaymentNotices } from "../src/controllers/paymentController.js";
import {
  getNotifications, markNotificationRead, markAllNotificationsRead, clearNotifications,
} from "../src/controllers/notificationController.js";

const user = { _id: "recipient", role: "provider" };
const id = "123456789012345678901234";
const res = {
  status(code) { return { json: (body) => ({ code, ...body }) }; },
  json: (body) => body,
};

test("opening a page returns both states and counts unread across pages without writing", async (t) => {
  const update = t.mock.method(Notification, "updateMany", async () => ({}));
  const find = t.mock.method(Notification, "find", () => ({
    select() { return this; }, sort() { return this; }, skip() { return this; }, limit() { return this; },
    lean: async () => [{ readAt: new Date() }, { readAt: null }],
  }));
  t.mock.method(Notification, "countDocuments", async (filter) => filter.readAt === null ? 14 : 25);
  const result = await getNotifications({ user, query: { limit: "2" } }, res);
  assert.deepEqual(find.mock.calls[0].arguments[0], { recipient: user._id, clearedAt: null });
  assert.equal(result.total, 25);
  assert.equal(result.unreadCount, 14);
  assert.deepEqual(result.notifications.map((item) => item.isRead), [true, false]);
  assert.equal(update.mock.callCount(), 0);
});

test("individual reads are scoped to one visible notification belonging to the caller", async (t) => {
  const write = t.mock.method(Notification, "findOneAndUpdate", async () => ({
    toObject: () => ({ _id: id, readAt: new Date() }),
  }));
  const result = await markNotificationRead({ user, params: { notificationId: id } }, res);
  const [filter, update] = write.mock.calls[0].arguments;
  assert.deepEqual(filter, { _id: id, recipient: user._id, clearedAt: null });
  assert.ok(update.$set.readAt instanceof Date);
  assert.equal(result.notification.isRead, true);
});

test("mark all preserves history and clearing hides it without changing read timestamps", async (t) => {
  const write = t.mock.method(Notification, "updateMany", async () => ({ modifiedCount: 2 }));
  const payments = t.mock.method(PaymentNoticeState, "updateOne", async () => ({}));
  await markAllNotificationsRead({ user }, res);
  await clearNotifications({ user }, res);
  const [read, clear] = write.mock.calls.map((call) => call.arguments);
  assert.deepEqual(read[0], { recipient: user._id, clearedAt: null, readAt: null });
  assert.deepEqual(Object.keys(read[1].$set), ["readAt"]);
  assert.deepEqual(clear[0], { recipient: user._id, clearedAt: null });
  assert.deepEqual(Object.keys(clear[1].$set), ["clearedAt"]);
  assert.ok(payments.mock.calls[0].arguments[1].$max.readThrough);
  assert.ok(payments.mock.calls[1].arguments[1].$max.clearedThrough);
});

test("payment reads survive reloads for the participant only, and a new payment remains unread", async (t) => {
  const booking = { _id: id, status: "completed", updatedAt: new Date("2026-01-10T10:00:00Z") };
  const state = { readIds: [] };
  t.mock.method(Booking, "find", () => ({
    select() { return this; }, sort() { return this; }, limit() { return this; }, lean: async () => [booking],
  }));
  t.mock.method(Booking, "exists", async (filter) => filter.provider === user._id);
  t.mock.method(PaymentNoticeState, "findById", () => ({ lean: async () => state }));
  t.mock.method(PaymentNoticeState, "updateOne", async (_, update) => state.readIds.push(update.$addToSet.readIds));
  const get = async () => (await getPaymentNotices({ user }, res)).notices[0];
  const first = await get();
  assert.equal(first.isRead, false);
  const params = { notificationId: first.id };
  assert.equal((await markNotificationRead({ user: { ...user, _id: "other" }, params }, res)).code, 404);
  await markNotificationRead({ user, params }, res);
  assert.equal((await get()).isRead, true);
  state.clearedThrough = booking.updatedAt;
  assert.equal(await get(), undefined);
  booking.updatedAt = new Date("2026-01-11T10:00:00Z");
  assert.equal((await get()).isRead, false);
});

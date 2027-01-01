import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import User from "../src/models/User.js";
import Notification from "../src/models/Notification.js";
import { notifyAllAdmins } from "../src/utils/adminAlerts.js";
import { eligibleAdmins } from "../src/utils/adminAccess.js";

test("admin alert notification types validate without request references", async () => {
  const types = [
    "admin-new-complaint",
    "admin-new-provider",
    "admin-suspension-appeal",
    "admin-complaint-reminder",
    "admin-verification-reminder",
  ];

  for (const type of types) {
    const notification = new Notification({
      recipient: new mongoose.Types.ObjectId(),
      type,
      title: "Admin alert",
      message: "An action is required.",
      targetPath: "/admin/complaints",
    });

    await assert.doesNotReject(() => notification.validate());
    assert.equal(notification.requestId, null);
  }
});

test("suspension appeal alerts target admins who can review provider suspensions", async (t) => {
  const adminId = new mongoose.Types.ObjectId();
  let filter;
  t.mock.method(User, "find", (query) => {
    filter = query;
    return { select: () => ({ lean: async () => [{ _id: adminId }] }) };
  });
  let savedEntries;

  await notifyAllAdmins({
    type: "admin-suspension-appeal",
    title: "Suspension appeal submitted",
    message: "Review this appeal.",
    targetPath: "/admin/dashboard",
  }, {
    permission: "providers",
    saveNotifications: async (entries) => {
      savedEntries = entries;
      return entries;
    },
  });

  assert.deepEqual(filter, eligibleAdmins("providers"));
  assert.equal(savedEntries[0].recipientId, adminId);
  assert.equal(savedEntries[0].type, "admin-suspension-appeal");
});

test("notifyAllAdmins creates one notification entry for each active admin", async () => {
  const adminIds = [
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
  ];
  let savedEntries;

  const result = await notifyAllAdmins(
    {
      type: "admin-new-complaint",
      title: "New complaint",
      message: "Review within 24 hours.",
      targetPath: "/admin/complaints",
    },
    {
      findAdmins: async () => adminIds.map((_id) => ({ _id })),
      saveNotifications: async (entries) => {
        savedEntries = entries;
        return entries;
      },
    }
  );

  assert.equal(result, savedEntries);
  assert.deepEqual(
    savedEntries.map((entry) => entry.recipientId),
    adminIds
  );
  assert.ok(savedEntries.every((entry) => entry.type === "admin-new-complaint"));
});

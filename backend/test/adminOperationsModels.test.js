import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import AdminAuditLog from "../src/models/AdminAuditLog.js";
import Complaint from "../src/models/Complaint.js";
import Notification from "../src/models/Notification.js";
import User from "../src/models/User.js";

test("admin audit entries require actor, action, target, reason and timestamp", async () => {
  const log = new AdminAuditLog({
    actorId: new mongoose.Types.ObjectId(),
    action: "provider.suspended",
    targetType: "provider",
    targetId: new mongoose.Types.ObjectId(),
    reason: "Repeated policy violations",
    metadata: { reasonCode: "policy_violation" },
  });

  await assert.doesNotReject(() => log.validate());
  assert.ok(log.timestamp instanceof Date);
});

test("complaints validate append-only timeline, assignee, outcome and SLA fields", async () => {
  const complaint = new Complaint({
    complainant: new mongoose.Types.ObjectId(),
    complainantRole: "customer",
    category: "service",
    subject: "Service issue",
    description: "The service was not completed.",
    assignedTo: new mongoose.Types.ObjectId(),
    resolutionOutcome: "Provider contacted the customer.",
    slaDueAt: new Date(),
    timeline: [{
      status: "open",
      note: "Complaint submitted.",
      actorRole: "customer",
      actorId: new mongoose.Types.ObjectId(),
    }],
  });

  await assert.doesNotReject(() => complaint.validate());
  assert.equal(complaint.timeline.length, 1);
});

test("provider lifecycle history stores structured reason and actor", async () => {
  const user = new User({
    name: "Test Provider",
    email: "provider@example.com",
    password: "password123",
    role: "provider",
    lifecycleHistory: [{
      action: "suspended",
      reasonCode: "safety_concern",
      reason: "Documented safety concern.",
      actorId: new mongoose.Types.ObjectId(),
    }],
  });

  await assert.doesNotReject(() => user.validate());
});

test("administrative notifications do not require a service request reference", async () => {
  const notification = new Notification({
    recipient: new mongoose.Types.ObjectId(),
    type: "provider-suspended",
    title: "Provider account suspended",
    message: "Your account has been suspended.",
    targetPath: "/provider/dashboard",
  });

  await assert.doesNotReject(() => notification.validate());
  assert.equal(notification.requestId, null);
});

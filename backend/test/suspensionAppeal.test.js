import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../src/models/User.js";
import { submitSuspensionAppeal } from "../src/routes/operations.js";

const response = () => ({
  status(code) {
    this.code = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
  sendStatus(code) {
    this.code = code;
    return this;
  },
});

test("customer suspension appeals save the suspension context and notify admins", async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const account = {
    _id: userId,
    name: "Customer One",
    email: "customer@example.com",
    role: "customer",
    password: "password-hash",
    lifecycleHistory: [
      { action: "suspended", reasonCode: "policy_violation", reason: "Old suspension." },
      { action: "reactivated", reason: "Appeal approved." },
      { action: "suspended", reasonCode: "safety_concern", reason: "Safety review required." },
    ],
  };
  let update;
  let alert;
  let alertOptions;
  t.mock.method(User, "findOne", (filter) => {
    assert.equal(filter.email, account.email);
    assert.deepEqual(filter.role, { $in: ["customer", "provider"] });
    assert.equal(filter.isActive, false);
    return { select: async () => account };
  });
  t.mock.method(User, "updateOne", async (filter, change) => {
    assert.equal(String(filter._id), String(userId));
    assert.equal(filter.isActive, false);
    update = change.$set.appeal;
    return { modifiedCount: 1 };
  });
  t.mock.method(bcrypt, "compare", async () => true);

  const res = response();
  await submitSuspensionAppeal({
    body: {
      email: account.email,
      password: "correct-password",
      message: "I addressed the safety concern and request another review.",
    },
  }, res, {
    notifyAdmins: async (notification, options) => {
      alert = notification;
      alertOptions = options;
      return [{}];
    },
    notifyWorkspace: () => {},
  });

  assert.equal(res.code, undefined);
  assert.equal(update.message, "I addressed the safety concern and request another review.");
  assert.equal(update.suspensionReasonCode, "safety_concern");
  assert.equal(update.suspensionReason, "Safety review required.");
  assert.equal(alert.type, "admin-suspension-appeal");
  assert.match(alert.message, /Safety concern/);
  assert.match(alert.message, /Safety review required/);
  assert.match(alert.message, /I addressed the safety concern/);
  assert.equal(alert.targetPath, "/admin/dashboard");
  assert.equal(alertOptions.permission, "providers");
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  selectComplaintReminders,
  selectProviderVerificationReminders,
} from "../src/utils/adminReminders.js";

const hour = 60 * 60 * 1000;
const now = new Date("2026-01-15T12:00:00.000Z");

test("complaint reminder selection respects status, age, and reminder interval", () => {
  const complaints = [
    {
      _id: "open-due",
      status: "open",
      createdAt: new Date(now.getTime() - 13 * hour),
      lastAdminReminderAt: null,
    },
    {
      _id: "open-too-young",
      status: "open",
      createdAt: new Date(now.getTime() - 11 * hour),
      lastAdminReminderAt: null,
    },
    {
      _id: "open-recently-reminded",
      status: "open",
      createdAt: new Date(now.getTime() - 30 * hour),
      lastAdminReminderAt: new Date(now.getTime() - 2 * hour),
    },
    {
      _id: "in-review-due",
      status: "in-review",
      createdAt: new Date(now.getTime() - hour),
      assignedTo: "admin-1",
      lastAdminReminderAt: new Date(now.getTime() - 7 * hour),
    },
    {
      _id: "in-review-recently-reminded",
      status: "in-review",
      createdAt: new Date(now.getTime() - 10 * hour),
      lastAdminReminderAt: new Date(now.getTime() - hour),
    },
    {
      _id: "resolved",
      status: "resolved",
      createdAt: new Date(now.getTime() - 40 * hour),
      lastAdminReminderAt: null,
    },
  ];

  const reminders = selectComplaintReminders(complaints, now);
  assert.deepEqual(
    reminders.map(({ complaint, kind }) => [complaint._id, kind]),
    [
      ["open-due", "open"],
      ["in-review-due", "in-review"],
    ]
  );
});

test("provider verification reminders select pending providers after 24 hours", () => {
  const providers = [
    {
      _id: "pending-due",
      role: "provider",
      providerVerification: "pending",
      createdAt: new Date(now.getTime() - 25 * hour),
      lastAdminReminderAt: null,
    },
    {
      _id: "pending-too-young",
      role: "provider",
      providerVerification: "pending",
      createdAt: new Date(now.getTime() - 23 * hour),
      lastAdminReminderAt: null,
    },
    {
      _id: "pending-recently-reminded",
      role: "provider",
      providerVerification: "pending",
      createdAt: new Date(now.getTime() - 50 * hour),
      lastAdminReminderAt: new Date(now.getTime() - 23 * hour),
    },
    {
      _id: "approved",
      role: "provider",
      providerVerification: "approved",
      createdAt: new Date(now.getTime() - 50 * hour),
      lastAdminReminderAt: null,
    },
  ];

  assert.deepEqual(
    selectProviderVerificationReminders(providers, now).map(
      (provider) => provider._id
    ),
    ["pending-due"]
  );
});

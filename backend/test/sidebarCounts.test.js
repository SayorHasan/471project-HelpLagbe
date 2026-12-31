import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import Booking from "../src/models/Booking.js";
import Complaint from "../src/models/Complaint.js";
import User from "../src/models/User.js";
import ServiceRequest from "../src/models/ServiceRequest.js";
import { getAdminUsers, getDashboardSummary } from "../src/controllers/adminController.js";
import {
  EMPTY_SIDEBAR_COUNTS,
  OPEN_BOOKING_STATUSES,
  UNRESOLVED_COMPLAINT_STATUSES,
  getSidebarCounts,
  quotationNeedsProviderAttention,
} from "../src/utils/sidebarCounts.js";

const id = () => new mongoose.Types.ObjectId();
const provider = { _id: id(), role: "provider", providerVerification: "approved" };
const customerId = id();
const future = new Date(Date.now() + 86400000);
const openRequest = { customer: customerId, status: "active", progressStatus: "requested", preferredStart: future };
const offer = (proposedBy, price) => ({ proposedBy, price, createdAt: new Date() });
const quote = (overrides) => ({
  provider: provider._id, status: "pending", revisionCount: 0, ...overrides,
});

test("the provider is asked to act when the customer made the latest offer", () => {
  const q = quote({ offers: [offer(provider._id, 1200), offer(customerId, 900)] });
  assert.equal(quotationNeedsProviderAttention(q, openRequest, provider), true);
});

test("no attention needed while the provider is waiting for the customer", () => {
  const q = quote({ offers: [offer(provider._id, 1200)] });
  assert.equal(quotationNeedsProviderAttention(q, openRequest, provider), false);
});

test("a declined counter-offer needs a revised offer, until revisions run out or the request closes", () => {
  const declined = quote({ status: "counter_declined", offers: [offer(provider._id, 1200), offer(customerId, 900)] });
  assert.equal(quotationNeedsProviderAttention(declined, openRequest, provider), true);
  assert.equal(quotationNeedsProviderAttention({ ...declined, revisionCount: 3 }, openRequest, provider), false);
  assert.equal(quotationNeedsProviderAttention(declined, { ...openRequest, status: "hired" }, provider), false);
});

test("a quotation on a closed request never needs attention", () => {
  const q = quote({ offers: [offer(provider._id, 1200), offer(customerId, 900)] });
  assert.equal(quotationNeedsProviderAttention(q, { ...openRequest, status: "cancelled" }, provider), false);
});

test("pending and rejected providers get zeros without any database work", async () => {
  const getUnreadSummary = async () => { throw new Error("must not be called"); };
  for (const providerVerification of ["pending", "rejected"]) {
    const counts = await getSidebarCounts(
      { _id: id(), role: "provider", providerVerification },
      { getUnreadSummary }
    );
    assert.deepEqual(counts, EMPTY_SIDEBAR_COUNTS);
  }
});

test("the endpoint allows customers, providers and admins", async () => {
  const { default: router } = await import("../src/routes/dashboardRoutes.js");
  const layer = router.stack.find((entry) => entry.route?.path === "/sidebar-counts");
  assert.ok(layer, "route exists");
  assert.equal(layer.route.methods.get, true);
  assert.equal(layer.route.stack.length, 3); // protect, authorizeRoles, handler
  const authorize = layer.route.stack[1].handle;
  for (const role of ["customer", "provider", "admin"]) {
    let allowed = false;
    authorize({ user: { role } }, {}, () => { allowed = true; });
    assert.equal(allowed, true);
  }
});

test("admin sidebar and overview share pending and unresolved counts", async (t) => {
  const getUnreadSummary = async () => { throw new Error("admins do not use unread messages"); };
  const mock = (model, method, implementation) => t.mock.method(model, method, implementation);
  mock(User, "countDocuments", async (filter) => {
    if (filter.role === "provider" && filter.providerVerification === "pending") {
      assert.deepEqual(filter, { role: "provider", providerVerification: "pending", isActive: true });
      return 3;
    }
    if (filter.role === "provider" && filter.providerVerification === "approved") {
      assert.deepEqual(filter, { role: "provider", providerVerification: "approved", isActive: true });
      return 8;
    }
    assert.deepEqual(filter, {});
    return 20;
  });
  mock(Complaint, "countDocuments", async (filter) => {
    assert.deepEqual(filter, { status: { $in: ["open", "in-review"] } });
    return 6;
  });
  mock(ServiceRequest, "countDocuments", async (filter) => {
    assert.deepEqual(filter, { status: "active" });
    return 4;
  });
  mock(Booking, "countDocuments", async (filter) => {
    assert.deepEqual(filter, { status: "completed" });
    return 5;
  });

  assert.deepEqual(
    await getSidebarCounts({ _id: id(), role: "admin" }, { getUnreadSummary }),
    { ...EMPTY_SIDEBAR_COUNTS, pendingVerifications: 3, complaints: 6 }
  );
  let response;
  const res = { status: (code) => { assert.equal(code, 200); return res; }, json: (body) => { response = body; } };
  await getDashboardSummary({}, res);
  assert.deepEqual(response, { success: true, summary: {
    totalUsers: 20, verifiedProviders: 8, pendingVerifications: 3,
    activeRequests: 4, completedBookings: 5, openComplaints: 6,
  } });
});

test("the verified provider drill-down filters the user queue to active approved providers", async (t) => {
  let filter;
  t.mock.method(User, "find", (query) => {
    filter = query;
    const chain = { select: () => chain, sort: () => chain, skip: () => chain, limit: () => chain, lean: async () => [] };
    return chain;
  });
  t.mock.method(User, "countDocuments", async (query) => {
    assert.deepEqual(query, filter);
    return 0;
  });
  let response;
  const res = { status: (code) => { assert.equal(code, 200); return res; }, json: (body) => { response = body; } };
  await getAdminUsers({ query: { role: "provider", verification: "approved" } }, res);
  assert.deepEqual(filter, { role: "provider", providerVerification: "approved", isActive: true });
  assert.equal(response.total, 0);
});

test("completed and cancelled bookings, and resolved complaints, stop being counted", () => {
  const bookingStatuses = Booking.schema.path("status").enumValues;
  const complaintStatuses = Complaint.schema.path("status").enumValues;

  // Every counted status is a real model status...
  for (const status of OPEN_BOOKING_STATUSES) assert.ok(bookingStatuses.includes(status));
  for (const status of UNRESOLVED_COMPLAINT_STATUSES) assert.ok(complaintStatuses.includes(status));
  // ...and finishing a booking or resolving a complaint removes it from the badge.
  for (const status of ["completed", "cancelled"]) assert.ok(!OPEN_BOOKING_STATUSES.includes(status));
  for (const status of ["resolved", "rejected"]) assert.ok(!UNRESOLVED_COMPLAINT_STATUSES.includes(status));
});

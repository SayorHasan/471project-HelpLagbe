import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import http from "node:http";
import { io as connectSocket } from "socket.io-client";
import Complaint from "../src/models/Complaint.js";
import Booking from "../src/models/Booking.js";
import Message from "../src/models/Message.js";
import User from "../src/models/User.js";
import Notification from "../src/models/Notification.js";
import AdminAuditLog from "../src/models/AdminAuditLog.js";
import SuspendedIdentity from "../src/models/SuspendedIdentity.js";
import { createComplaint, enforceComplaint, getMyComplaint, sendComplaintMessage } from "../src/controllers/complaintController.js";
import { captureBookingEvidence, presentCase, syncBookingDispute } from "../src/utils/complaintResolution.js";
import { createComplaintSlaDueAt, getComplaintPriority } from "../src/utils/complaintSla.js";
import { closeRealtime, initializeRealtime } from "../src/realtime.js";
import { generateAccessToken } from "../src/utils/accessToken.js";

const id = () => new mongoose.Types.ObjectId();
const res = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
const select = (value) => ({ select: () => ({ lean: async () => value }) });

test("complaint categories assign critical, high and standard deadlines", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  for (const category of ["harassment", "safety", "fraud", "behavior"]) assert.equal(getComplaintPriority(category), "CRITICAL");
  for (const category of ["payment", "cancellation", "no-show"]) assert.equal(getComplaintPriority(category), "HIGH");
  for (const category of ["service", "other"]) assert.equal(getComplaintPriority(category), "STANDARD");
  assert.equal(createComplaintSlaDueAt(now, "safety").toISOString(), "2026-12-01T02:00:00.000Z");
  assert.equal(createComplaintSlaDueAt(now, "HIGH").toISOString(), "2026-12-01T06:00:00.000Z");
  assert.equal(createComplaintSlaDueAt(now).toISOString(), "2026-12-02T00:00:00.000Z");
});

test("booking evidence captures only participants and stores an immutable digest", async (t) => {
  const customer = id(), provider = id(), bookingId = id();
  const messages = [{ _id: id(), sender: customer, text: "original", createdAt: new Date() }];
  t.mock.method(Message, "find", (filter) => {
    assert.deepEqual(filter.sender.$in, [customer, provider]);
    return { sort: () => ({ lean: async () => messages }) };
  });
  const booking = { _id: bookingId, customer, provider, agreedPrice: 1200, paymentStatus: "paid", jobTitle: "Repair" };
  const snapshot = await captureBookingEvidence(booking);
  assert.equal(snapshot.messages[0].text, "original");
  assert.equal(snapshot.booking.agreedPrice, 1200);
  assert.equal(snapshot.booking.paymentStatus, "paid");
  assert.match(snapshot.digest, /^[a-f0-9]{64}$/);
  const model = new Complaint({ complainant: customer, complainantRole: "customer", againstUser: provider, category: "safety", subject: "x", description: "y", evidenceSnapshot: snapshot });
  assert.equal(model.schema.path("evidenceSnapshot").options.immutable, true);
});

test("private channels and evidence are filtered for each participant", () => {
  const complainant = id(), reported = id(), admin = id();
  const complaint = { complainant, againstUser: reported, evidenceSnapshot: { booking: {} }, evidence: [{ storedName: "initial" }],
    messages: [{ channel: "complainant", text: "A" }, { channel: "reported", text: "B" }, { channel: "internal", text: "C" }] };
  assert.deepEqual(presentCase(complaint, { _id: complainant, role: "customer" }).messages.map((m) => m.text), ["A"]);
  const reportedCase = presentCase(complaint, { _id: reported, role: "provider" });
  assert.deepEqual(reportedCase.messages.map((m) => m.text), ["B"]);
  assert.equal(reportedCase.evidenceSnapshot, undefined);
  assert.equal(reportedCase.evidence, undefined);
  assert.deepEqual(presentCase(complaint, { _id: admin, role: "admin" }).messages.map((m) => m.text), ["A", "B", "C"]);
});

test("booking hold stays active while another complaint is unresolved and clears when none remain", async (t) => {
  let remaining = true;
  const updates = [];
  t.mock.method(Complaint, "exists", async (filter) => { assert.deepEqual(filter.status.$in, ["open", "in-review"]); return remaining; });
  t.mock.method(Booking, "updateOne", async (_, update) => { updates.push(update.$set); });
  await syncBookingDispute(id());
  remaining = false;
  await syncBookingDispute(id());
  assert.deepEqual(updates, [{ hasActiveDispute: true, payoutStatus: "held" }, { hasActiveDispute: false, payoutStatus: "available" }]);
});

test("filing a safety case captures evidence, freezes booking, flags the reported user and notifies them", async (t) => {
  const customer = id(), provider = id(), bookingId = id();
  let created, held, flagged, notifications = [];
  t.mock.method(Booking, "findById", async () => ({ _id: bookingId, customer, provider, agreedPrice: 500 }));
  t.mock.method(Message, "find", () => ({ sort: () => ({ lean: async () => [] }) }));
  t.mock.method(Complaint, "create", async (data) => { created = data; return { ...data, _id: id() }; });
  t.mock.method(Complaint, "exists", async () => true);
  t.mock.method(Complaint, "countDocuments", async () => 1);
  t.mock.method(Booking, "updateOne", async (_, update) => { held = update.$set; });
  t.mock.method(User, "updateOne", async (_, update) => { flagged = update.$set; });
  t.mock.method(Notification, "insertMany", async (entries) => { notifications = entries; return []; });
  t.mock.method(User, "find", () => select([]));
  const response = res();
  await createComplaint({ user: { _id: customer, role: "customer" }, body: { bookingId: String(bookingId), category: "safety", subject: "Unsafe", description: "Details" } }, response);
  assert.equal(response.code, 201);
  assert.equal(created.priority, "CRITICAL");
  assert.equal(created.slaDueAt - created.timeline[0].createdAt, 2 * 3600000);
  assert.equal(held.hasActiveDispute, true);
  assert.equal(flagged.underReview, true);
  assert.equal(notifications[0].type, "complaint-opened");
  assert.equal(String(notifications[0].recipient), String(provider));
});

test("admin channel routing rejects spoofing and only admins can send internal notes", async (t) => {
  const customer = id(), provider = id(), complaintId = id();
  const complaint = { _id: complaintId, complainant: customer, complainantRole: "customer", againstUser: provider };
  let pushed;
  t.mock.method(Complaint, "findById", async () => complaint);
  t.mock.method(Complaint, "updateOne", async (_, update) => { pushed = update.$push.messages; });
  t.mock.method(AdminAuditLog, "create", async () => ({}));
  t.mock.method(Notification, "insertMany", async () => []);
  t.mock.method(User, "find", () => select([]));
  let response = res();
  await sendComplaintMessage({ params: { complaintId: String(complaintId) }, user: { _id: customer, role: "customer" }, body: { channel: "internal", text: "hidden" } }, response);
  assert.equal(response.code, 400);
  assert.equal(pushed, undefined);
  response = res();
  await sendComplaintMessage({ params: { complaintId: String(complaintId) }, user: { _id: provider, role: "provider" }, body: { text: "reply" } }, response);
  assert.equal(response.code, 201);
  assert.equal(pushed.channel, "reported");
  response = res();
  await sendComplaintMessage({ params: { complaintId: String(complaintId) }, user: { _id: id(), role: "admin" }, body: { channel: "internal", text: "private" } }, response);
  assert.equal(response.code, 201);
  assert.equal(pushed.channel, "internal");
});

test("warning enforcement increments a participant strike and audits the case", async (t) => {
  const customer = id(), provider = id(), complaintId = id(), admin = id();
  let audit, saved, notification;
  t.mock.method(Complaint, "findById", async () => ({ _id: complaintId, complainant: customer, complainantRole: "customer", againstUser: provider }));
  t.mock.method(User, "findOneAndUpdate", (filter, update) => {
    assert.equal(String(filter._id), String(provider));
    assert.equal(update.$inc.warningCount, 1);
    assert.equal(update.$push.lifecycleHistory.metadata.complaintId, complaintId);
    return { select: async () => ({ _id: provider, role: "provider", warningCount: 1, isActive: true }) };
  });
  t.mock.method(Complaint, "updateOne", async (_, update) => { saved = update.$push.enforcements; });
  t.mock.method(AdminAuditLog, "create", async (entry) => { audit = entry; });
  t.mock.method(Notification, "insertMany", async (entries) => { notification = entries[0]; return []; });
  const response = res();
  await enforceComplaint({ params: { complaintId: String(complaintId) }, user: { _id: admin, role: "admin" }, body: { action: "warn", userId: String(provider), reason: "Violation" } }, response);
  assert.equal(response.code, 200);
  assert.equal(audit.action, "complaint.warn");
  assert.equal(audit.targetId, complaintId);
  assert.equal(saved.target, String(provider));
  assert.equal(saved.type, "formal_warning");
  assert.equal(saved.reason, "Violation");
  assert.equal(saved.actorId, admin);
  assert.equal(String(notification.recipient), String(provider));
  assert.match(notification.message, /Violation/);
  assert.equal(notification.targetPath, `/provider/complaints?case=${complaintId}`);
  assert.equal(response.body.enforcement.type, "formal_warning");
});

test("case enforcement records are private to their target and available to admins", () => {
  const customer = id(), provider = id(), admin = id();
  const complaint = new Complaint({ complainant: customer, complainantRole: "customer", againstUser: provider, category: "other", subject: "x", description: "y",
    enforcements: [
      { target: provider, action: "warn", type: "formal_warning", reason: "Private warning", actorId: admin },
      { target: customer, action: "suspend", type: "account_suspended", reason: "Private suspension", actorId: admin },
    ] });
  assert.deepEqual(presentCase(complaint, { _id: customer, role: "customer" }).enforcements.map((entry) => entry.reason), ["Private suspension"]);
  assert.deepEqual(presentCase(complaint, { _id: provider, role: "provider" }).enforcements.map((entry) => entry.reason), ["Private warning"]);
  assert.deepEqual(presentCase(complaint, { _id: admin, role: "admin" }).enforcements.map((entry) => entry.reason), ["Private warning", "Private suspension"]);
  assert.deepEqual(presentCase(complaint, { _id: id(), role: "customer" }).enforcements, []);
});

test("complaint suspension and lifting suspend and restore the selected participant with reasons and history", async (t) => {
  const customer = id(), provider = id(), complaintId = id(), admin = id();
  let active = true;
  const entries = [], notifications = [], audits = [], identityActions = [];
  const complaint = { _id: complaintId, complainant: { _id: customer }, complainantRole: "provider", againstUser: { _id: provider } };
  t.mock.method(Complaint, "findById", async () => complaint);
  t.mock.method(Complaint, "updateOne", async (_, update) => { entries.push(update.$push.enforcements); });
  t.mock.method(User, "findOne", () => ({ select: async () => ({ _id: customer, role: "provider", isActive: active, email: "provider@example.com" }) }));
  t.mock.method(User, "findOneAndUpdate", (filter, update) => ({ select: async () => {
    assert.deepEqual(filter.isActive, active ? { $ne: false } : false);
    active = update.$set.isActive;
    return { _id: customer, role: "provider", isActive: active, warningCount: 0 };
  } }));
  t.mock.method(SuspendedIdentity, "bulkWrite", async () => { identityActions.push("suspend"); });
  t.mock.method(SuspendedIdentity, "updateMany", async () => { identityActions.push("lift"); });
  t.mock.method(AdminAuditLog, "create", async (entry) => { audits.push(entry); });
  t.mock.method(Notification, "insertMany", async (items) => { notifications.push(...items); return []; });
  t.mock.method(User, "findById", () => ({ select: async () => null }));
  const request = (action, reason, userId = String(customer)) => ({ params: { complaintId: String(complaintId) }, user: { _id: admin, role: "admin" }, body: { action, reason, userId } });
  let response = res();
  await enforceComplaint(request("suspend", "Safety violation"), response);
  assert.equal(response.code, 200);
  assert.equal(response.body.user.isActive, false);
  assert.equal(active, false);
  response = res();
  await enforceComplaint(request("suspend", "Again"), response);
  assert.equal(response.code, 409);
  response = res();
  await enforceComplaint(request("lift", "Reviewed and cleared"), response);
  assert.equal(response.code, 200);
  assert.equal(response.body.user.isActive, true);
  assert.equal(active, true);
  assert.deepEqual(identityActions, ["suspend", "lift"]);
  assert.deepEqual(entries.map(({ action, type, reason }) => ({ action, type, reason })), [
    { action: "suspend", type: "account_suspended", reason: "Safety violation" },
    { action: "lift", type: "suspension_lifted", reason: "Reviewed and cleared" },
  ]);
  assert.deepEqual(audits.map((entry) => entry.action), ["provider.suspended", "complaint.suspend", "provider.reactivated", "complaint.lift"]);
  assert.ok(notifications.every((entry) => String(entry.recipient) === String(customer)));
  assert.ok(notifications.some((entry) => entry.type === "complaint-updated" && entry.targetPath === `/provider/complaints?case=${complaintId}`));
  response = res();
  await enforceComplaint(request("lift", "Already active"), response);
  assert.equal(response.code, 409);
  response = res();
  await enforceComplaint(request("lift", "", String(provider)), response);
  assert.equal(response.code, 400);
  response = res();
  await enforceComplaint(request("warn", "Not a participant", String(id())), response);
  assert.equal(response.code, 400);
});

test("a participant can load a linked complaint directly without exposing the other participant's warning", async (t) => {
  const customer = id(), provider = id(), complaintId = id(), admin = id();
  const complaint = new Complaint({ _id: complaintId, complainant: customer, complainantRole: "customer", againstUser: provider, category: "other", subject: "x", description: "y",
    enforcements: [{ target: provider, action: "warn", type: "formal_warning", reason: "Private warning", actorId: admin }] });
  t.mock.method(Complaint, "findById", async () => complaint);
  t.mock.method(complaint, "populate", async () => complaint);
  const response = res();
  await getMyComplaint({ params: { complaintId: String(complaintId) }, user: { _id: provider, role: "provider" } }, response);
  assert.equal(response.code, 200);
  assert.equal(response.body.complaint.enforcements[0].reason, "Private warning");
  const other = res();
  await getMyComplaint({ params: { complaintId: String(complaintId) }, user: { _id: customer, role: "customer" } }, other);
  assert.deepEqual(other.body.complaint.enforcements, []);
  const stranger = res();
  await getMyComplaint({ params: { complaintId: String(complaintId) }, user: { _id: id(), role: "customer" } }, stranger);
  assert.equal(stranger.code, 403);
});

test("issuing a warning sends a realtime case invalidation to participants and admins without leaking the reason", { timeout: 5000 }, async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "complaint-warning-realtime";
  const customer = id(), provider = id(), admin = id(), complaintId = id();
  const users = new Map([[String(customer), { _id: customer, role: "customer", isActive: true, tokenVersion: 0 }],
    [String(provider), { _id: provider, role: "provider", isActive: true, tokenVersion: 0 }],
    [String(admin), { _id: admin, role: "admin", isActive: true, tokenVersion: 0 }]]);
  t.mock.method(User, "findById", (userId) => ({ select: async () => users.get(String(userId)) }));
  t.mock.method(User, "findOneAndUpdate", () => ({ select: async () => ({ _id: provider, role: "provider", isActive: true, warningCount: 1 }) }));
  t.mock.method(Complaint, "findById", async () => ({ _id: complaintId, complainant: customer, complainantRole: "customer", againstUser: provider, status: "open" }));
  t.mock.method(Complaint, "updateOne", async () => ({}));
  t.mock.method(AdminAuditLog, "create", async () => ({}));
  t.mock.method(Notification, "insertMany", async () => []);
  const server = http.createServer();
  await initializeRealtime(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const clients = [...users.values()].map((user) => connectSocket(`http://127.0.0.1:${server.address().port}`, {
    autoConnect: false, reconnection: false, auth: { token: generateAccessToken(user) },
  }));
  t.after(async () => {
    clients.forEach((client) => client.disconnect());
    await closeRealtime();
    if (server.listening) await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  await Promise.all(clients.map((client) => new Promise((resolve, reject) => {
    client.once("connect", resolve);
    client.once("connect_error", reject);
    client.connect();
  })));
  const events = clients.map((client) => new Promise((resolve) => client.once("complaint:updated", resolve)));
  const response = res();
  await enforceComplaint({ params: { complaintId: String(complaintId) }, user: users.get(String(admin)), body: { action: "warn", userId: String(provider), reason: "Private reason" } }, response);
  assert.equal(response.code, 200);
  assert.deepEqual(await Promise.all(events), Array(3).fill({ complaintId: String(complaintId), status: "open" }));
});

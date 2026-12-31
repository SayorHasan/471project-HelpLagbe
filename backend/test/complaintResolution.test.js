import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import Complaint from "../src/models/Complaint.js";
import Booking from "../src/models/Booking.js";
import Message from "../src/models/Message.js";
import User from "../src/models/User.js";
import Notification from "../src/models/Notification.js";
import AdminAuditLog from "../src/models/AdminAuditLog.js";
import { createComplaint, enforceComplaint, sendComplaintMessage } from "../src/controllers/complaintController.js";
import { captureBookingEvidence, presentCase, syncBookingDispute } from "../src/utils/complaintResolution.js";
import { createComplaintSlaDueAt, getComplaintPriority } from "../src/utils/complaintSla.js";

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
  let audit;
  t.mock.method(Complaint, "findById", async () => ({ _id: complaintId, complainant: customer, complainantRole: "customer", againstUser: provider }));
  t.mock.method(User, "findOneAndUpdate", (filter, update) => {
    assert.equal(String(filter._id), String(provider));
    assert.equal(update.$inc.warningCount, 1);
    return { select: async () => ({ _id: provider, warningCount: 1 }) };
  });
  t.mock.method(AdminAuditLog, "create", async (entry) => { audit = entry; });
  t.mock.method(Notification, "insertMany", async () => []);
  const response = res();
  await enforceComplaint({ params: { complaintId: String(complaintId) }, user: { _id: admin, role: "admin" }, body: { action: "warn", userId: String(provider), reason: "Violation" } }, response);
  assert.equal(response.code, 200);
  assert.equal(audit.action, "complaint.warn");
  assert.equal(audit.targetId, complaintId);
});

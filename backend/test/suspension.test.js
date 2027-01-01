import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import http from "node:http";
import { io as connectSocket } from "socket.io-client";
import User from "../src/models/User.js";
import SuspendedIdentity from "../src/models/SuspendedIdentity.js";
import AdminAuditLog from "../src/models/AdminAuditLog.js";
import Notification from "../src/models/Notification.js";
import { getAdminUsers, setUserSuspension } from "../src/controllers/adminController.js";
import { register } from "../src/controllers/authController.js";
import { getDeviceId, getIdentitySignals, getRequestIp, normalizeEmail, normalizePhone } from "../src/utils/identitySignals.js";
import { findRegistrationRisk } from "../src/utils/suspendedIdentities.js";
import { generateAccessToken } from "../src/utils/accessToken.js";
import { closeRealtime, disconnectUserSockets, initializeRealtime } from "../src/realtime.js";
import { protect } from "../src/middleware/authMiddleware.js";

const id = () => new mongoose.Types.ObjectId();
const response = () => ({
  status(code) { this.code = code; return this; },
  json(body) { this.body = body; return this; },
});
const select = (value) => ({ select: () => ({ lean: async () => value }) });

test("normalizes email aliases, phones, forwarded IPs and device tokens", () => {
  assert.equal(normalizeEmail(" User.Name+shop@Googlemail.com "), "username@gmail.com");
  assert.equal(normalizeEmail("User+shop@Example.com"), "user@example.com");
  assert.equal(normalizePhone("+880 1700-000000"), "01700000000");
  assert.equal(normalizePhone("008801700000000"), "01700000000");
  assert.equal(normalizePhone("+1 (555) 123-4567"), "15551234567");
  const req = { headers: { "x-forwarded-for": "203.0.113.4, 10.0.0.1", "x-device-id": "device-123" }, ip: "127.0.0.1" };
  assert.equal(getRequestIp(req), "203.0.113.4");
  assert.equal(getRequestIp({ ip: "::ffff:127.0.0.1" }), "127.0.0.1");
  assert.equal(getDeviceId(req), "device-123");
  assert.equal(getDeviceId({ headers: { "x-device-id": "invalid token" } }), "");
  assert.deepEqual(getIdentitySignals({ email: "a+b@example.com", phone: "01700000000", registrationIp: "1.2.3.4", lastLoginIp: "1.2.3.4", deviceIds: ["one", "one"] }), [
    { kind: "ip", value: "1.2.3.4" }, { kind: "email", value: "a@example.com" },
    { kind: "phone", value: "01700000000" }, { kind: "device", value: "one" },
  ]);
});

test("suspension blocks email, phone and device but only flags a recent IP", async (t) => {
  let matches = [];
  t.mock.method(SuspendedIdentity, "find", (filter) => {
    assert.equal(filter.active, true);
    return select(matches);
  });
  for (const kind of ["email", "phone", "device"]) {
    matches = [{ kind, suspendedAt: new Date() }];
    assert.deepEqual(await findRegistrationRisk({ email: "a@example.com", phone: "123", device: "device", ip: "1.2.3.4" }), { blocked: kind });
  }
  matches = [{ kind: "ip", suspendedAt: new Date() }];
  assert.deepEqual(await findRegistrationRisk({ ip: "1.2.3.4" }), { flaggedIp: "1.2.3.4" });
  matches = [{ kind: "ip", suspendedAt: new Date(Date.now() - 31 * 86400000) }];
  assert.deepEqual(await findRegistrationRisk({ ip: "1.2.3.4" }), {});
});

test("registration rejects blocked identities and persists a flagged shared IP without blocking", async (t) => {
  let blocked = false;
  let created;
  t.mock.method(SuspendedIdentity, "find", () => select(blocked ? [{ kind: "phone" }] : [{ kind: "ip", suspendedAt: new Date() }]));
  t.mock.method(User, "findOne", async () => null);
  t.mock.method(User, "create", async (data) => { created = data; return { _id: id(), ...data }; });
  const req = { headers: { "x-forwarded-for": "1.2.3.4", "x-device-id": "device-1" }, body: { name: "New User", email: "New+one@example.com", password: "password123", phone: "+8801700000000" } };
  blocked = true;
  let res = response();
  await register(req, res);
  assert.equal(res.code, 403);
  assert.match(res.body.message, /suspended account/i);
  assert.equal(created, undefined);
  blocked = false;
  res = response();
  await register(req, res);
  assert.equal(res.code, 201);
  assert.equal(created.normalizedEmail, "new@example.com");
  assert.equal(created.normalizedPhone, "01700000000");
  assert.equal(created.registrationIp, "1.2.3.4");
  assert.deepEqual(created.deviceIds, ["device-1"]);
  assert.equal(created.riskFlagged, true);
  assert.equal(created.riskMatchedIp, "1.2.3.4");
});

test("admins can suspend and unsuspend customers and providers, retain reasons, and manage blacklist entries", async (t) => {
  const adminId = id();
  const userId = id();
  let active = true;
  let role = "customer";
  let operations = [];
  let audit;
  let notification;
  let deactivated;
  t.mock.method(User, "findOne", () => ({ select: async () => ({
    _id: userId, role, isActive: active, email: "User+one@example.com", phone: "01700000000",
    registrationIp: "1.2.3.4", deviceIds: ["device-1"],
  }) }));
  t.mock.method(User, "findOneAndUpdate", (filter, update) => ({ select: async () => {
    assert.deepEqual(filter.isActive, active ? { $ne: false } : false);
    active = update.$set.isActive;
    assert.equal(update.$inc.tokenVersion, 1);
    assert.equal(update.$push.lifecycleHistory.actorId, adminId);
    return { _id: userId, role, isActive: active };
  } }));
  t.mock.method(SuspendedIdentity, "bulkWrite", async (entries) => { operations = entries; });
  t.mock.method(SuspendedIdentity, "updateMany", async (filter, update) => { deactivated = { filter, update }; });
  t.mock.method(AdminAuditLog, "create", async (entry) => { audit = entry; return entry; });
  t.mock.method(Notification, "insertMany", async (entries) => { notification = entries[0]; return []; });
  const req = (suspended, reason) => ({ params: { userId: String(userId) }, user: { _id: adminId }, body: { suspended, reason } });
  let res = response();
  await setUserSuspension(req(true, ""), res);
  assert.equal(res.code, 400);
  res = response();
  await setUserSuspension(req(true, "Repeated abuse"), res);
  assert.equal(res.code, 200);
  assert.equal(res.body.user.isActive, false);
  assert.deepEqual(operations.map(({ updateOne }) => updateOne.filter.kind), ["ip", "email", "phone", "device"]);
  assert.equal(audit.actorId, adminId);
  assert.equal(audit.targetId, userId);
  assert.equal(audit.reason, "Repeated abuse");
  assert.ok(audit.timestamp === undefined || audit.timestamp instanceof Date);
  assert.equal(notification.type, "customer-suspended");
  res = response();
  await setUserSuspension(req(false), res);
  assert.equal(res.code, 200);
  assert.equal(res.body.user.isActive, true);
  assert.deepEqual(deactivated, { filter: { userId, active: true }, update: { $set: { active: false } } });
  assert.equal(notification.type, "customer-reactivated");
  role = "provider";
  res = response();
  await setUserSuspension(req(true, "Repeated abuse"), res);
  assert.equal(res.code, 200);
  assert.equal(res.body.provider, res.body.user);
  assert.equal(notification.type, "provider-suspended");
  res = response();
  await setUserSuspension({ ...req(true, "reason"), params: { providerId: String(adminId) } }, res);
  assert.equal(res.code, 403);
});

test("admin user search combines escaped name, email, phone and IP filters with status", async (t) => {
  let filter;
  t.mock.method(User, "find", (query) => {
    filter = query;
    const chain = { select: () => chain, sort: () => chain, skip: () => chain, limit: () => chain, lean: async () => [] };
    return chain;
  });
  t.mock.method(User, "countDocuments", async () => 0);
  const res = response();
  await getAdminUsers({ query: { search: "a.b", status: "flagged" } }, res);
  assert.equal(res.code, 200);
  assert.equal(filter.riskFlagged, true);
  assert.deepEqual(filter.$or.map((entry) => Object.keys(entry)[0]), ["name", "email", "phone", "registrationIp", "lastLoginIp"]);
  assert.equal(filter.$or[0].name.source, "a\\.b");
  await getAdminUsers({ query: { status: "suspended" } }, response());
  assert.equal(filter.isActive, false);
  await getAdminUsers({ query: { status: "active" } }, response());
  assert.equal(filter.isActive, true);
});

test("protected actions reject a suspended user and active sockets disconnect immediately", async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "suspension-socket-test";
  const userId = id();
  const user = { _id: userId, role: "customer", isActive: true, tokenVersion: 0 };
  t.mock.method(User, "findById", () => ({ select: async () => user, then: (resolve) => Promise.resolve(user).then(resolve) }));
  const server = http.createServer();
  await initializeRealtime(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const client = connectSocket(`http://127.0.0.1:${server.address().port}`, {
    autoConnect: false, reconnection: false, auth: { token: generateAccessToken(user) },
  });
  t.after(async () => {
    client.disconnect();
    await closeRealtime();
    if (server.listening) await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  await new Promise((resolve, reject) => {
    client.once("connect", resolve);
    client.once("connect_error", reject);
    client.connect();
  });
  user.isActive = false;
  const res = response();
  let next = false;
  await protect({ headers: { authorization: `Bearer ${generateAccessToken(user)}` }, method: "POST" }, res, () => { next = true; });
  assert.equal(res.code, 403);
  assert.equal(next, false);
  const disconnected = new Promise((resolve) => client.once("disconnect", resolve));
  disconnectUserSockets(userId);
  assert.equal(await disconnected, "io server disconnect");
});

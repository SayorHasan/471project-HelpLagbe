import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { io as connect } from "socket.io-client";
import User from "../src/models/User.js";
import Booking from "../src/models/Booking.js";
import ServiceRequest from "../src/models/ServiceRequest.js";
import Availability from "../src/models/Availability.js";
import Quotation from "../src/models/Quotation.js";
import Notification from "../src/models/Notification.js";
import { updateMyAvailability } from "../src/controllers/availabilityController.js";
import { generateAccessToken } from "../src/utils/accessToken.js";
import { initializeRealtime, closeRealtime } from "../src/realtime.js";
import { updateMyProfile } from "../src/controllers/profileController.js";

test("saving matching preferences refreshes every provider session after persistence", { timeout: 8000 }, async (t) => {
  process.env.JWT_SECRET = "local-test-only";
  delete process.env.REDIS_URL;
  const user = {
    _id: "p1", role: "provider", isActive: true, tokenVersion: 0,
    providerVerification: "approved",
    serviceAreas: ["Dhaka"], serviceCategories: ["Plumbing"],
    save: t.mock.fn(async () => {}),
  };
  t.mock.method(User, "findById", () => ({ select: async () => user }));
  let schedule;
  const writes = t.mock.method(Notification, "bulkWrite", async () => ({}));
  t.mock.method(Booking, "find", () => ({ select: () => ({ lean: async () => [] }) }));
  t.mock.method(Availability, "findOne", () => ({ lean: async () => schedule }));
  t.mock.method(Availability, "findOneAndUpdate", async (_, update) => {
    schedule = update.$set;
    return schedule;
  });
  t.mock.method(Quotation, "find", async () => [{ request: "quoted" }]);
  const find = t.mock.method(ServiceRequest, "find", () => ({
    sort: async () => ["open", "quoted", "blocked", "late"].map((_id) => ({
      _id, category: "Cleaning", area: "Mirpur",
      preferredStart: new Date(`2099-12-25T${_id === "blocked" ? "06" : _id === "late" ? "14" : "04"}:30:00Z`),
      toObject() { return { ...this }; },
    })),
  }));
  const http = createServer();
  const server = await initializeRealtime(http);
  const clients = [];
  t.after(async () => {
    clients.forEach((client) => client.close());
    await closeRealtime();
  });
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  for (let i = 0; i < 2; i++) {
    const client = connect(`http://127.0.0.1:${http.address().port}`, {
      auth: { token: generateAccessToken(user) }, forceNew: true,
    });
    clients.push(client);
    await new Promise((resolve, reject) => {
      client.once("connect", resolve);
      client.once("connect_error", reject);
    });
    const socket = server.sockets.sockets.get(client.id);
    assert.ok(socket.rooms.has("category:Plumbing"));
    socket.join("booking:existing");
  }
  const emitted = t.mock.method(server, "in");
  const save = (body) => updateMyProfile({ user, body }, {
    status(code) { assert.equal(code, 200); return this; },
    json(data) { return data; },
  });
  const waitForSync = () => Promise.all(clients.map(client => once(client, "workspace:sync")));
  const profileSync = waitForSync();
  await save({ serviceAreas: [" Dhaka ", "Dhaka"], name: "Provider" });
  await profileSync;
  assert.equal(emitted.mock.callCount(), 0);
  const refreshed = Promise.all(clients.map(client => new Promise(resolve => client.once("opportunities:refresh", resolve))));
  await save({ serviceAreas: ["Mirpur"], serviceCategories: ["Cleaning"] });
  await refreshed;
  assert.equal(emitted.mock.callCount(), 1);
  assert.deepEqual(emitted.mock.calls[0].arguments, ["user:p1"]);
  for (const socket of server.sockets.sockets.values()) {
    assert.ok(socket.rooms.has("area:Mirpur"));
    assert.ok(socket.rooms.has("category:Cleaning"));
    assert.ok(socket.rooms.has("booking:existing"));
    assert.ok(socket.rooms.has("providers:approved"));
    assert.ok(!socket.rooms.has("area:Dhaka"));
    assert.ok(!socket.rooms.has("category:Plumbing"));
  }
  const workingDays = Array.from({ length: 7 }, (_, day) => ({
    day, isWorking: true, startTime: "09:00", endTime: "17:00",
  }));
  const saveSchedule = async (holidays) => {
    const synced = waitForSync();
    await updateMyAvailability({
      user, body: { workingDays, holidays, unavailablePeriods: [{
        startDate: "2099-12-25T06:00:00Z", endDate: "2099-12-25T08:00:00Z",
      }] },
    }, {
      status(code) { assert.equal(code, 200); return this; },
      json(data) { return data; },
    });
    await synced;
  };
  await saveSchedule(["2099-12-25"]);
  assert.equal(writes.mock.callCount(), 0);
  await saveSchedule([]);
  const filter = find.mock.calls.at(-1).arguments[0];
  assert.equal(filter.status, "active");
  assert.ok(filter.preferredStart.$gt instanceof Date);
  assert.deepEqual(filter.category.$in, ["Cleaning"]);
  assert.ok(filter.area.$in.some(pattern => pattern.test("Mirpur")));
  assert.equal(writes.mock.callCount(), 1);
  const operations = writes.mock.calls[0].arguments[0];
  assert.equal(operations.length, 1);
  const { updateOne } = operations[0];
  assert.deepEqual(updateOne.filter, { recipient: "p1", requestId: "open", type: "new-job-available" });
  assert.equal(updateOne.upsert, true);
  assert.deepEqual(Object.keys(updateOne.update), ["$setOnInsert"]);
  assert.match(updateOne.update.$setOnInsert.message, /Cleaning in Mirpur.*10:30/);
  await saveSchedule([]);
  assert.deepEqual(writes.mock.calls[1].arguments[0][0].updateOne.filter, updateOne.filter);
  assert.ok(Notification.schema.indexes().some(([keys, options]) =>
    keys.recipient && keys.requestId && options.unique &&
    options.partialFilterExpression?.type === "new-job-available"));
});

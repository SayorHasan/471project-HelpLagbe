import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { io as connect } from "socket.io-client";
import User from "../src/models/User.js";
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
  await save({ serviceAreas: [" Dhaka ", "Dhaka"], name: "Provider" });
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
});

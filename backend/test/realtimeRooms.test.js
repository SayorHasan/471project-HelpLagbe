import assert from "node:assert/strict";
import test from "node:test";
import {
  getRealtimeRooms,
  publishToUsers,
} from "../src/utils/realtimeRooms.js";

test("authenticated sockets only join their own private room", () => {
  assert.deepEqual(
    getRealtimeRooms({
      userId: "customer-1",
      role: "customer",
      providerApproved: false,
    }),
    ["user:customer-1"]
  );
});

test("only approved providers join the request marketplace room", () => {
  assert.deepEqual(
    getRealtimeRooms({
      userId: "provider-1",
      role: "provider",
      providerApproved: true,
    }),
    ["user:provider-1", "providers:approved"]
  );
  assert.deepEqual(
    getRealtimeRooms({
      userId: "provider-2",
      role: "provider",
      providerApproved: false,
    }),
    ["user:provider-2"]
  );
});

test("private notifications reach both participants without duplicate emits", () => {
  const emitted = [];
  const socketServer = {
    to: (room) => ({
      emit: (event, payload) => emitted.push({ room, event, payload }),
    }),
  };
  const payload = { requestId: "request-1" };

  publishToUsers(
    socketServer,
    ["customer-1", "provider-1", "customer-1"],
    "quotation:updated",
    payload
  );

  assert.deepEqual(emitted, [
    { room: "user:customer-1", event: "quotation:updated", payload },
    { room: "user:provider-1", event: "quotation:updated", payload },
  ]);
});

test("socket users cannot join a client-selected room", () => {
  assert.deepEqual(
    getRealtimeRooms({
      userId: "customer-1",
      role: "customer",
      room: "user:victim",
    }),
    ["user:customer-1"]
  );
});

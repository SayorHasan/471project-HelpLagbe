import assert from "node:assert/strict";
import test from "node:test";
import {
  getRealtimeRooms,
  publishToRooms,
  publishToUsers,
} from "../src/utils/realtimeRooms.js";

test("authenticated sockets join their private and role rooms", () => {
  assert.deepEqual(
    getRealtimeRooms({
      userId: "customer-1",
      role: "customer",
      providerApproved: false,
    }),
    ["user:customer-1", "role:customer"]
  );
});

test("providers join role, service-area, and approved marketplace rooms", () => {
  assert.deepEqual(
    getRealtimeRooms({
      userId: "provider-1",
      role: "provider",
      providerApproved: true,
      serviceAreas: ["Dhaka", "North Dhaka", "Dhaka", " "],
    }),
    [
      "user:provider-1",
      "role:provider",
      "area:Dhaka",
      "area:North Dhaka",
      "providers:approved",
    ]
  );
  assert.deepEqual(
    getRealtimeRooms({
      userId: "provider-2",
      role: "provider",
      providerApproved: false,
    }),
    ["user:provider-2", "role:provider"]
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

test("message events target the user and booking rooms as one deduplicated broadcast", () => {
  const emitted = [];
  const socketServer = {
    to: (room) => {
      const rooms = [room];
      const operator = {
        to: (nextRoom) => {
          rooms.push(nextRoom);
          return operator;
        },
        emit: (event, payload) => emitted.push({ rooms: [...rooms], event, payload }),
      };
      return operator;
    },
  };
  const payload = { _id: "message-1" };

  publishToRooms(
    socketServer,
    ["user:customer-1", "booking:booking-1", "booking:booking-1"],
    "new_message",
    payload
  );

  assert.deepEqual(emitted, [{
    rooms: ["user:customer-1", "booking:booking-1"],
    event: "new_message",
    payload,
  }]);
});

test("socket users cannot join a client-selected room", () => {
  assert.deepEqual(
    getRealtimeRooms({
      userId: "customer-1",
      role: "customer",
      room: "user:victim",
    }),
    ["user:customer-1", "role:customer"]
  );
});

import assert from "node:assert/strict";
import mongoose from "mongoose";
import test from "node:test";
import Message from "../src/models/Message.js";

test("new messages have an empty readBy list by default", () => {
  const message = new Message({
    booking: new mongoose.Types.ObjectId(),
    sender: new mongoose.Types.ObjectId(),
    text: "Hello",
  });

  assert.deepEqual(message.readBy, []);
});

test("messages can record the users who have read them", () => {
  const senderId = new mongoose.Types.ObjectId();
  const readerId = new mongoose.Types.ObjectId();
  const message = new Message({
    booking: new mongoose.Types.ObjectId(),
    sender: senderId,
    text: "Hello",
    readBy: [senderId, readerId],
  });

  assert.deepEqual(
    message.readBy.map((userId) => userId.toString()),
    [senderId.toString(), readerId.toString()]
  );
});

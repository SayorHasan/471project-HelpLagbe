import assert from "node:assert/strict";
import test from "node:test";
import Message from "../src/models/Message.js";
import { MAX_MESSAGE_LENGTH, getMessageLengthError } from "../src/utils/messageValidation.js";

test("messages up to the limit pass and longer ones get a clear error", () => {
  assert.equal(getMessageLengthError("a".repeat(MAX_MESSAGE_LENGTH)), null);
  assert.equal(getMessageLengthError(""), null);
  assert.equal(getMessageLengthError(undefined), null);
  assert.equal(
    getMessageLengthError("a".repeat(MAX_MESSAGE_LENGTH + 1)),
    "Message cannot exceed 2000 characters."
  );
});

test("surrounding spaces do not count towards the limit", () => {
  assert.equal(getMessageLengthError(`  ${"a".repeat(MAX_MESSAGE_LENGTH)}  `), null);
});

test("the shared limit matches the Message model so the two cannot drift", () => {
  assert.equal(Message.schema.path("text").options.maxlength, MAX_MESSAGE_LENGTH);
});

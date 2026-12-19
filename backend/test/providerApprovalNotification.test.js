import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import Notification from "../src/models/Notification.js";

test("provider approval notifications validate and need no service request", async () => {
  const notification = new Notification({
    recipient: new mongoose.Types.ObjectId(),
    type: "provider-approved",
    title: "Provider application approved",
    message: "Your provider application was approved. You can now find requests and send quotations.",
    targetPath: "/provider/dashboard",
  });

  await assert.doesNotReject(() => notification.validate());
  assert.equal(notification.requestId, null);
});

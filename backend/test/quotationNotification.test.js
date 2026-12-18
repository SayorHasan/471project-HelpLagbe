import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import Notification from "../src/models/Notification.js";

test("customer quotation receipt notifications validate with a deep link", async () => {
  const notification = new Notification({
    recipient: new mongoose.Types.ObjectId(),
    type: "quotation-received",
    title: "New quotation received",
    message: "A provider submitted a quotation of ৳500.",
    requestId: new mongoose.Types.ObjectId(),
    quotationId: new mongoose.Types.ObjectId(),
    targetPath: "/customer/requests/request-id/quotations",
  });

  await assert.doesNotReject(notification.validate());
});

import "dotenv/config";

import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import ServiceRequest from "../src/models/ServiceRequest.js";
import User from "../src/models/User.js";
import { normalizeEmail, normalizePhone } from "../src/utils/identitySignals.js";
import { activateSuspendedIdentities } from "../src/utils/suspendedIdentities.js";

const requestsWithoutIdFilter = {
  $or: [
    { requestId: { $exists: false } },
    { requestId: null },
    { requestId: "" },
  ],
};

const migrate = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI must be configured before running migrations.");
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const openedRequests = await ServiceRequest.updateMany(
    { status: "open" },
    { $set: { status: "active" } }
  );
  const completedRequests = await ServiceRequest.updateMany(
    { status: "completed" },
    { $set: { status: "hired" } }
  );

  let backfilledRequestIds = 0;
  for await (const request of ServiceRequest.find(requestsWithoutIdFilter)
    .select("_id")
    .lean()
    .cursor()) {
    const result = await ServiceRequest.updateOne(
      { _id: request._id, ...requestsWithoutIdFilter },
      { $set: { requestId: `HL-${randomUUID().toUpperCase()}` } }
    );
    backfilledRequestIds += result.modifiedCount;
  }

  let backfilledIdentities = 0;
  for await (const user of User.find({
    $or: [{ normalizedEmail: { $exists: false } }, { normalizedPhone: { $exists: false } }],
  }).select("email phone role isActive +normalizedEmail +normalizedPhone +registrationIp +lastLoginIp +deviceId +deviceIds").lean().cursor()) {
    const normalizedEmail = normalizeEmail(user.email);
    const normalizedPhone = normalizePhone(user.phone);
    const result = await User.updateOne({ _id: user._id }, {
      $set: { normalizedEmail, normalizedPhone },
    });
    backfilledIdentities += result.modifiedCount;
    if (!user.isActive && ["customer", "provider"].includes(user.role)) {
      await activateSuspendedIdentities({ ...user, normalizedEmail, normalizedPhone });
    }
  }

  console.log(JSON.stringify({
    type: "migration.complete",
    openedRequests: openedRequests.modifiedCount,
    completedRequests: completedRequests.modifiedCount,
    backfilledRequestIds,
    backfilledIdentities,
  }));
};

try {
  await migrate();
} catch (error) {
  console.error(JSON.stringify({
    type: "migration.failed",
    errorName: error.name || "Error",
    message: error.message,
  }));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

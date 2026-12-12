import "dotenv/config";

import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import app from "./src/app.js";
import { initializeRealtime } from "./src/realtime.js";
import ServiceRequest from "./src/models/ServiceRequest.js";

const PORT = process.env.PORT || 3000;

const startServer = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected successfully");

    await ServiceRequest.updateMany(
      { status: "open" },
      { $set: { status: "active" } }
    );
    await ServiceRequest.updateMany(
      { status: "completed" },
      { $set: { status: "hired" } }
    );
    const requestsWithoutId = await ServiceRequest.find({
      $or: [
        { requestId: { $exists: false } },
        { requestId: null },
        { requestId: "" },
      ],
    })
      .select("_id")
      .lean();
    for (const request of requestsWithoutId) {
      await ServiceRequest.updateOne(
        { _id: request._id, $or: [{ requestId: { $exists: false } }, { requestId: null }, { requestId: "" }] },
        { $set: { requestId: `HL-${randomUUID().toUpperCase()}` } }
      );
    }

    const httpServer = createServer(app);
    initializeRealtime(httpServer);
    httpServer.listen(PORT, () => {
      console.log(`HelpLagbe server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
import "dotenv/config";

import { createServer } from "node:http";
import mongoose from "mongoose";
import app from "./src/app.js";
import { closeRealtime, initializeRealtime } from "./src/realtime.js";
import { isEmailVerificationSkipped } from "./src/utils/emailVerificationPolicy.js";
import {
  startAdminReminders,
  stopAdminReminders,
} from "./src/utils/adminReminders.js";

const PORT = Number(process.env.PORT) || 3000;
const log = (type, details = {}) =>
  console.log(JSON.stringify({ type, ...details }));

let httpServer;
let realtimeServer;
let shuttingDown = false;

const closeHttpServer = () =>
  new Promise((resolve, reject) => {
    if (!httpServer?.listening) {
      resolve();
      return;
    }

    httpServer.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });

const shutdown = async (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  stopAdminReminders();
  log("server.shutdown.started", { signal });

  let failed = false;
  try {
    if (realtimeServer) {
      await closeRealtime();
    } else {
      await closeHttpServer();
    }
  } catch (error) {
    failed = true;
    console.error(JSON.stringify({
      type: "server.shutdown.failed",
      signal,
      errorName: error.name || "Error",
      message: error.message,
    }));
  }

  try {
    await mongoose.disconnect();
  } catch (error) {
    failed = true;
    console.error(JSON.stringify({
      type: "database.disconnect.failed",
      signal,
      errorName: error.name || "Error",
      message: error.message,
    }));
  }

  if (failed) process.exitCode = 1;
  else log("server.shutdown.complete", { signal });
};

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

const startServer = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI must be configured before starting the server.");
    }

    await mongoose.connect(process.env.MONGODB_URI);
    log("database.connected");
    if (isEmailVerificationSkipped()) {
      log("auth.email_verification_skipped", {
        warning: "SKIP_EMAIL_VERIFICATION is true. Use it only for demos.",
      });
    }

    httpServer = createServer(app);
    realtimeServer = await initializeRealtime(httpServer);
    await new Promise((resolve, reject) => {
      httpServer.once("error", reject);
      httpServer.listen(PORT, () => {
        httpServer.off("error", reject);
        resolve();
      });
    });
    log("server.started", { port: httpServer.address().port });
    startAdminReminders();
  } catch (error) {
    process.exitCode = 1;
    console.error(JSON.stringify({
      type: "server.startup.failed",
      errorName: error.name || "Error",
      message: error.message,
    }));
    try {
      if (realtimeServer) {
        await closeRealtime();
      } else {
        await closeHttpServer();
      }
    } catch (closeError) {
      console.error(JSON.stringify({
        type: "server.startup.cleanup.failed",
        errorName: closeError.name || "Error",
        message: closeError.message,
      }));
    }
    await mongoose.disconnect();
  }
};

await startServer();

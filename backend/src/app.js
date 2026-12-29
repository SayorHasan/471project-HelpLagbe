import business from "./routes/business.js";
import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import operations from "./routes/operations.js";
import { refreshCatalogue } from "./services/catalogue.js";
import pushRoutes from "./routes/push.js";
import authRoutes from "./routes/authRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import availabilityRoutes from "./routes/availabilityRoutes.js";
import serviceRequestRoutes from "./routes/serviceRequestRoutes.js";
import "./models/Quotation.js";
import "./models/Booking.js";
import quotationRoutes from "./routes/quotationRoutes.js";
import customerTools from "./routes/customerTools.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import marketplaceRoutes from "./routes/marketplaceRoutes.js";
import professionalRoutes from "./routes/professionalRoutes.js";
import workspaceRoutes from "./routes/workspaceRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import phoneRoutes from "./routes/phoneRoutes.js";
import financeRoutes from "./routes/financeRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import imageRoutes from "./routes/imageRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import historyRoutes from "./routes/historyRoutes.js";
import complaintRoutes from "./routes/complaintRoutes.js";
import geocodingRoutes from "./routes/geocodingRoutes.js";
import sentimentRoutes from "./routes/sentimentRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import messageRoutes from "./routes/messageRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import { getClientOrigin } from "./utils/clientOrigin.js";
import { getTrustedProxyHops } from "./utils/trustProxy.js";
import { notFoundHandler, errorHandler } from "./middleware/errorMiddleware.js";

const app = express();
app.set("trust proxy", getTrustedProxyHops());

app.use((req, res, next) => {
  const requestedId = req.get("x-request-id");
  const requestId =
    typeof requestedId === "string" &&
    /^[\da-zA-Z._:-]{1,128}$/.test(requestedId)
      ? requestedId
      : randomUUID();
  const startedAt = Date.now();

  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);
  res.once("finish", () => {
    console.log(JSON.stringify({
      type: "http.request",
      requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      durationMs: Date.now() - startedAt,
    }));
  });
  next();
});

app.use(
  cors({
    origin: getClientOrigin(),
    credentials: true,
    exposedHeaders: ["X-Request-Id"],
  })
);

app.use(express.json({
  limit: "8mb",
  verify: (req, _res, buffer) => {
    if (req.originalUrl.split("?")[0] === "/api/payments/webhook") {
      req.rawBody = Buffer.from(buffer);
    }
  },
}));

app.use("/uploads", uploadRoutes);

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to HelpLagbe API",
  });
});

const livenessHandler = (req, res) => {
  res.set("X-HelpLagbe-Live-Operations", "1");
  return res.status(200).json({
    success: true,
    status: "alive",
  });
};

app.get("/api/health", livenessHandler);
app.get("/api/health/live", livenessHandler);
app.get("/api/health/ready", (req, res) => {
  const dependencies = {
    database: mongoose.connection.readyState === 1,
    authentication: Boolean(process.env.JWT_SECRET?.trim()),
  };
  const ready = Object.values(dependencies).every(Boolean);

  return res.status(ready ? 200 : 503).json({
    success: ready,
    status: ready ? "ready" : "not-ready",
    dependencies,
  });
});

app.use("/api", async (req, res, next) => {
  if (mongoose.connection.readyState === 1) {
    const config = await refreshCatalogue();
    // Keep administration, existing jobs, messaging, payment callbacks and support available.
    if (config.maintenance && req.method === "POST" &&
        /^\/(service-requests\/?$|quotations(?:\/|$)|bookings\/accept\/)/i.test(req.path)) {
      return res.status(503).json({message:"Maintenance in progress. New jobs and offers are temporarily paused."});
    }
  }
  next();
});
app.use("/api/business", business);
app.use("/api/push", pushRoutes);
app.use("/api/operations", operations);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/availability", availabilityRoutes);
app.use("/api/service-requests", serviceRequestRoutes);
app.use("/api/quotations", quotationRoutes);
app.use("/api/customer-tools", customerTools);
app.use("/api/bookings", bookingRoutes);
app.use("/api/users", userRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/marketplace", marketplaceRoutes);
app.use("/api/professionals", professionalRoutes);
app.use("/api/workspaces", workspaceRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/phone", phoneRoutes);
app.use("/api/finance", financeRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/images", imageRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/complaints", complaintRoutes);
app.use("/api/geocoding", geocodingRoutes);
app.use("/api/sentiment", sentimentRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/dashboard", dashboardRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
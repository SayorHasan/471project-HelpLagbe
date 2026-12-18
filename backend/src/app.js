import express from "express";
import cors from "cors";
import path from "node:path";
import authRoutes from "./routes/authRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import availabilityRoutes from "./routes/availabilityRoutes.js";
import serviceRequestRoutes from "./routes/serviceRequestRoutes.js";
import "./models/Quotation.js";
import "./models/Booking.js";
import quotationRoutes from "./routes/quotationRoutes.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import marketplaceRoutes from "./routes/marketplaceRoutes.js";
import professionalRoutes from "./routes/professionalRoutes.js";
import workspaceRoutes from "./routes/workspaceRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import imageRoutes from "./routes/imageRoutes.js";
import historyRoutes from "./routes/historyRoutes.js";
import complaintRoutes from "./routes/complaintRoutes.js";
import geocodingRoutes from "./routes/geocodingRoutes.js";
import sentimentRoutes from "./routes/sentimentRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import { getClientOrigin } from "./utils/clientOrigin.js";
import { notFoundHandler, errorHandler } from "./middleware/errorMiddleware.js";

const app = express();

app.use(
  cors({
    origin: getClientOrigin(),
    credentials: true,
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

for (const folder of ["profile", "requests", "evidence"]) {
  app.use(
    `/uploads/${folder}`,
    express.static(path.resolve(process.cwd(), "uploads", folder))
  );
}

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to HelpLagbe API",
  });
});

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "HelpLagbe server is running",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/availability", availabilityRoutes);
app.use("/api/service-requests", serviceRequestRoutes);
app.use("/api/quotations", quotationRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/users", userRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/marketplace", marketplaceRoutes);
app.use("/api/professionals", professionalRoutes);
app.use("/api/workspaces", workspaceRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/images", imageRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/complaints", complaintRoutes);
app.use("/api/geocoding", geocodingRoutes);
app.use("/api/sentiment", sentimentRoutes);
app.use("/api/notifications", notificationRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      enum: [
        "new-job-available",
        "request-updated",
        "request-cancelled",
        "booking-verification",
        "booking-reschedule",
        "booking-progress",
        "booking-finance",
        "booking-cancelled",
        "quotation-received",
        "quotation-declined",
        "quotation-revised",
        "quotation-counteroffer",
        "provider-approved",
        "provider-rejected",
        "provider-suspended",
        "provider-reactivated",
        "customer-suspended",
        "customer-reactivated",
        "complaint-updated",
        "complaint-opened",
        "complaint-message",
        "admin-new-complaint",
        "admin-new-provider",
        "admin-suspension-appeal",
        "admin-complaint-reminder",
        "admin-verification-reminder",
      ],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ServiceRequest",
      default: null,
    },
    quotationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Quotation",
      default: null,
    },
    targetPath: {
      type: String,
      required: true,
      maxlength: 300,
    },
    readAt: {
      type: Date,
      default: null,
    },
    clearedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, readAt: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ recipient: 1, clearedAt: 1, createdAt: -1, _id: -1 });
// Both request creation and later settings saves can discover the same job.
notificationSchema.index(
  { recipient: 1, requestId: 1 },
  {
    unique: true,
    partialFilterExpression: { type: "new-job-available", requestId: { $type: "objectId" } },
  }
);

const Notification = mongoose.model("Notification", notificationSchema);

export default Notification;

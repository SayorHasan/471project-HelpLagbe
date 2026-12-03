
import mongoose from "mongoose";

const serviceRequestSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    category: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },

    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },

    preferredStart: {
      type: Date,
      required: true,
    },

    estimatedDurationMinutes: {
      type: Number,
      required: true,
      min: 15,
      max: 1440,
    },

    status: {
      type: String,
      enum: ["open", "hired", "cancelled", "completed"],
      default: "open",
    },

    hiredQuotation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Quotation",
      default: null,
    },

    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Helps find open requests and sort them by preferred service date.
serviceRequestSchema.index({
  status: 1,
  preferredStart: 1,
});

// Helps customers find their own requests.
serviceRequestSchema.index({
  customer: 1,
  createdAt: -1,
});

const ServiceRequest = mongoose.model(
  "ServiceRequest",
  serviceRequestSchema
);

export default ServiceRequest;

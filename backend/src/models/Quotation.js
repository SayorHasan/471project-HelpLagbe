
import mongoose from "mongoose";

const quotationSchema = new mongoose.Schema(
  {
    request: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ServiceRequest",
      required: true,
    },

    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    price: {
      type: Number,
      required: true,
      min: 1,
    },

    warrantyDays: { type: Number, default: 0, min: 0, max: 365 },

    estimatedDurationMinutes: {
      type: Number,
      required: true,
      min: 15,
      max: 1440,
    },

    proposal: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1500,
    },

    offers: {
      type: [
        {
          price: { type: Number, required: true, min: 1 },
          proposedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
          },
          createdAt: { type: Date, required: true, default: Date.now },
          message: { type: String, trim: true, maxlength: 1500, default: "" },
        },
      ],
      default: [],
    },

    status: {
      type: String,
      enum: [
        "pending",
        "counter_declined",
        "terms_updated",
        "accepted",
        "closed",
        "cancelled",
        "withdrawn",
      ],
      default: "pending",
    },

    declineReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },

    declinedAt: {
      type: Date,
      default: null,
    },

    declineHistory: {
      type: [
        {
          reason: { type: String, required: true, trim: true, maxlength: 500 },
          price: { type: Number, required: true, min: 1 },
          declinedAt: { type: Date, required: true, default: Date.now },
        },
      ],
      default: [],
    },

    declinedPrice: {
      type: Number,
      min: 1,
      default: null,
    },

    revisionCount: {
      type: Number,
      min: 0,
      default: 0,
    },

    progressStatus: {
      type: String,
      enum: [
        "requested",
        "quotation-received",
        "booked",
        "in-progress",
        "completed",
        "cancelled",
      ],
    },

    statusHistory: {
      type: [
        {
          status: {
            type: String,
            enum: [
              "requested",
              "quotation-received",
              "booked",
              "in-progress",
              "completed",
              "cancelled",
            ],
            required: true,
          },
          changedAt: { type: Date, required: true },
          changedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
          },
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// A provider can submit only one quotation per service request.
quotationSchema.index(
  { request: 1, provider: 1 },
  { unique: true }
);

// Helps customers retrieve quotations for a request.
quotationSchema.index({
  request: 1,
  status: 1,
  price: 1,
});

// Helps providers retrieve their submitted quotations.
quotationSchema.index({
  provider: 1,
  createdAt: -1,
});

const Quotation = mongoose.model("Quotation", quotationSchema);

export default Quotation;

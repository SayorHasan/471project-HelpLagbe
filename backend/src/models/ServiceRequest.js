
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { SERVICE_AREAS } from "../utils/serviceOptions.js";

const serviceRequestSchema = new mongoose.Schema(
  {
    requestId: {
      type: String,
      unique: true,
      sparse: true,
      default: () => `HL-${randomUUID().toUpperCase()}`,
    },

    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Null denotes a public marketplace request. A selected professional
    // can receive a private request without bypassing the quotation process.
    seriesId: mongoose.Schema.Types.ObjectId,
    visitNumber: Number,
    visitCount: Number,
    requestedPackage: {
      type: new mongoose.Schema({ tier:String, category:String, scope:String, price:Number, minutes:Number },{_id:false}),
    },
    targetProvider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    title: {
      type: String,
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

    area: {
      type: String,
      validate: value => SERVICE_AREAS.includes(value),
    },
    customArea: { type: String, trim: true, maxlength: 100 },

    coordinates: {
      lat: { type: Number, min: -90, max: 90 },
      lng: { type: Number, min: -180, max: 180 },
    },

    preferredStart: {
      type: Date,
      required: true,
    },

    estimatedDurationMinutes: {
      type: Number,
      default: 60,
      min: 15,
      max: 1440,
    },

    urgent: { type: Boolean, default: false },

    budget: {
      type: Number,
      min: 0,
    },

    referenceImages: {
      type: [String],
      default: [],
      validate: {
        validator: (images) => images.length <= 5,
        message: "A maximum of 5 reference images is allowed.",
      },
    },

    status: {
      type: String,
      enum: ["active", "hired", "cancelled"],
      default: "active",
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

    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    cancelledAt: {
      type: Date,
      default: null,
    },

    cancellationReason: {
      type: String,
      trim: true,
      default: null,
      maxlength: 500,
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

    quotationRevisionVersion: {
      type: Number,
      default: 0,
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

// Helps find active requests and sort them by preferred service date.
serviceRequestSchema.index({
  status: 1,
  preferredStart: 1,
});

serviceRequestSchema.index({
  status: 1,
  category: 1,
  area: 1,
  preferredStart: 1,
  createdAt: -1,
});

serviceRequestSchema.index({ targetProvider: 1, status: 1, preferredStart: 1 });

// Helps customers find their own requests.
serviceRequestSchema.index({
  customer: 1,
  createdAt: -1,
});

serviceRequestSchema.index({ createdAt: -1, area: 1, category: 1 });
const ServiceRequest = mongoose.model(
  "ServiceRequest",
  serviceRequestSchema
);

export default ServiceRequest;

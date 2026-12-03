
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

    status: {
      type: String,
      enum: ["pending", "accepted", "closed", "withdrawn"],
      default: "pending",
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

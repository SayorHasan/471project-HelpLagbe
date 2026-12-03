
import mongoose from "mongoose";

const bookingSchema = new mongoose.Schema(
  {
    request: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "ServiceRequest",
  required: true,
},

quotation: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "Quotation",
  required: true,
},

    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    startTime: {
      type: Date,
      required: true,
    },

    endTime: {
      type: Date,
      required: true,
    },

    agreedPrice: {
      type: Number,
      required: true,
      min: 1,
    },

    status: {
      type: String,
      enum: ["confirmed", "in-progress", "completed", "cancelled"],
      default: "confirmed",
    },
    cancellationReason: {
        type: String,
        trim: true,
        default: null,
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
  },
  {
    timestamps: true,
  }
);

// Helps detect overlapping bookings for a provider.
bookingSchema.index({
  provider: 1,
  status: 1,
  startTime: 1,
  endTime: 1,
});

// Helps customers retrieve their bookings.
bookingSchema.index({
  customer: 1,
  createdAt: -1,
});

// Helps providers retrieve their bookings.
bookingSchema.index({
  provider: 1,
  createdAt: -1,
});

const Booking = mongoose.model("Booking", bookingSchema);

export default Booking;

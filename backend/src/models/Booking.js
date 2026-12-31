 
import mongoose from "mongoose";
 
const earlyStartRequestSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ["pending", "approved", "declined", "expired"],
      required: true,
    },
    requestedAt: { type: Date, required: true },
    respondedAt: { type: Date, default: null },
    respondedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { _id: false }
);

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
 
    jobTitle: {
      type: String,
      trim: true,
      default: "",
    },
 
    jobCategory: {
      type: String,
      trim: true,
      default: "",
    },
 
    jobDescription: {
      type: String,
      trim: true,
      default: "",
    },
 
    serviceAddress: {
      type: String,
      trim: true,
      default: "",
    },
 
    serviceArea: {
      type: String,
      trim: true,
      default: "",
    },
 
    pricing: {type: new mongoose.Schema({
      packagePrice:Number, discount:Number, coupon:String, tier:String,
    },{_id:false})},
    revisit: {type: new mongoose.Schema({
      issue:String, startTime:Date, endTime:Date, status:String, response:String, requestedAt:Date,
    },{_id:false})},
    agreedPrice: {
      type: Number,
      required: true,
      min: 1,
    },
 
    // Payment is separate from job progress. Cash requires the provider's confirmation.
    localSession: { type: String, select: false },
    localCheckoutUrl: { type: String, select: false },
    localTransaction: String,
    localChannel: String,
    refund: {
      type: new mongoose.Schema({
        status: { type: String, enum: ["requested", "approved", "declined", "refunded"] },
        reason: String, decision: String, reference: String,
        requestedAt: Date, decidedAt: Date, completedAt: Date,
        decidedBy: mongoose.Schema.Types.ObjectId, completedBy: mongoose.Schema.Types.ObjectId,
      }, { _id: false }),
    },
    payout: {
      select: false,
      type: new mongoose.Schema({
        status: { type: String, enum: ["requested", "paid", "declined"] },
        requestedAt: Date, decidedAt: Date, commission: Number, amount: Number,
        reference: String, decidedBy: mongoose.Schema.Types.ObjectId, reason: String,
      }, { _id: false }),
    },
    paymentMethod: { type: String, enum: ["cash", "card", "sslcommerz"], default: null },
    cashReceiptStatus: {
      type: String,
      enum: ["pending", "received", "not-received"],
      default: null,
    },
    cashConfirmedAt: { type: Date, default: null },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "pending", "paid"],
      default: "unpaid",
    },
    stripeCheckoutSessionId: { type: String, default: null },
    stripePaymentAttemptId: { type: String, default: null },
    stripePaymentIntentId: { type: String, default: null },
    paymentPaidAt: { type: Date, default: null },
    paymentAmount: { type: Number, default: null },
    hasActiveDispute: { type: Boolean, default: false },
    payoutStatus: { type: String, enum: ["available", "held"], default: "available" },
    status: {
      type: String,
      enum: ["confirmed", "in-progress", "completed", "cancelled"],
      default: "confirmed",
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

    beforeImages: {
      type: [String],
      default: [],
      validate: {
        validator: (images) => images.length <= 5,
        message: "A maximum of 5 before images is allowed.",
      },
    },

    afterImages: {
      type: [String],
      default: [],
      validate: {
        validator: (images) => images.length <= 5,
        message: "A maximum of 5 after images is allowed.",
      },
    },

    cancellationReason: {
      type: String,
      trim: true,
      default: null,
      maxlength: 500,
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
    remindedFor: Date,
    onTheWayAt: Date,
    arrivedAt: Date,
    workSubmittedAt: Date,
    completionNotes: { type: String, maxlength: 1500 },
    warrantyDays: { type: Number, default: 0, min: 0, max: 365 },
    warrantyUntil: Date,
    verificationRequestedAt: { type: Date, select: false },
    scheduleLog: [{ at:Date, action:String, actor:String, start:Date }],
    reschedule: {
      type: new mongoose.Schema({
        proposedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        startTime: { type: Date, required: true },
        endTime: { type: Date, required: true },
        status: { type: String, enum: ["pending", "accepted", "declined", "withdrawn", "expired"], required: true },
      }),
      default: null,
    },
    earlyStartRequest: {
      type: earlyStartRequestSchema,
      default: undefined,
    },
  },
  {
    timestamps: true,
  }
);
 
// One booking per quotation and per service request.
bookingSchema.index({ quotation: 1 }, { unique: true });
bookingSchema.index({ request: 1 }, { unique: true });
 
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

bookingSchema.index({ createdAt: -1, _id: -1 });
bookingSchema.index({ status: 1, createdAt: -1, _id: -1 });
 
bookingSchema.index({ status: 1, startTime: 1 });
bookingSchema.index({ localTransaction: 1 }, { unique: true, sparse: true });

bookingSchema.index({ status: 1, cancelledAt: -1 });
bookingSchema.index({ paymentStatus: 1, paymentPaidAt: -1 });
// Many unpaid jobs have null references. Only actual payment identifiers must be unique.
for (const field of ["stripePaymentIntentId", "stripeCheckoutSessionId"]) {
  bookingSchema.index({ [field]:1 }, { unique:true, partialFilterExpression:{ [field]:{ $type:"string" } } });
}
const Booking = mongoose.model("Booking", bookingSchema);
 
export default Booking;
 
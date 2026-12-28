import mongoose from "mongoose";

const complaintTimelineSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ["open", "in-review", "resolved", "rejected"],
      required: true,
    },
    note: { type: String, trim: true, maxlength: 1000, default: "" },
    actorRole: {
      type: String,
      enum: ["customer", "provider", "admin"],
      required: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const complaintSchema = new mongoose.Schema(
  {
    complainant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    complainantRole: {
      type: String,
      enum: ["customer", "provider"],
      required: true,
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      default: null,
    },
    againstUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    category: {
      type: String,
      enum: ["service", "cancellation", "behavior", "other"],
      required: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    status: {
      type: String,
      enum: ["open", "in-review", "resolved", "rejected"],
      default: "open",
    },
    adminNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    handledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    statements: [{
      role: {type:String, enum:["customer","provider"], required:true},
      text: {type:String,required:true,maxlength:1000},
      createdAt: {type:Date, default:Date.now},
    }],
    timeline: {
      type: [complaintTimelineSchema],
      default: [],
    },
    resolutionOutcome: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },
    slaDueAt: {
      type: Date,
      default: null,
    },
    lastAdminReminderAt: {
      type: Date,
      default: null,
    },
    slaCompletedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

complaintSchema.index({ complainant: 1, createdAt: -1, _id: -1 });
complaintSchema.index({ status: 1, createdAt: -1, _id: -1 });
complaintSchema.index({ createdAt: -1, _id: -1 });
complaintSchema.index({ assignedTo: 1, status: 1, createdAt: -1 });
complaintSchema.index({ status: 1, slaDueAt: 1 });

const Complaint = mongoose.model("Complaint", complaintSchema);

export default Complaint;

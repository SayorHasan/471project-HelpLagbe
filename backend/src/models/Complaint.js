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

const attachmentSchema = new mongoose.Schema({
  storedName: { type: String, required: true },
  originalName: { type: String, required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
}, { _id: false });

const caseMessageSchema = new mongoose.Schema({
  sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  senderRole: { type: String, enum: ["customer", "provider", "admin"], required: true },
  channel: { type: String, enum: ["complainant", "reported", "internal"], required: true },
  text: { type: String, trim: true, maxlength: 2000, default: "" },
  attachments: { type: [attachmentSchema], default: [] },
  createdAt: { type: Date, default: Date.now, immutable: true },
});

const snapshotSchema = new mongoose.Schema({
  capturedAt: { type: Date, required: true },
  booking: { type: mongoose.Schema.Types.Mixed, required: true },
  messages: { type: [mongoose.Schema.Types.Mixed], default: [] },
  digest: { type: String, required: true },
}, { _id: false });

const enforcementSchema = new mongoose.Schema({
  target: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  action: { type: String, enum: ["warn", "suspend", "lift"], required: true },
  type: { type: String, enum: ["formal_warning", "account_suspended", "suspension_lifted"], required: true },
  reason: { type: String, trim: true, maxlength: 1000, required: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  createdAt: { type: Date, default: Date.now, immutable: true },
});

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
      enum: ["service", "service_quality", "cancellation", "behavior", "other", "harassment", "safety", "fraud", "payment", "no-show", "no_show"],
      required: true,
    },
    priority: { type: String, enum: ["CRITICAL", "HIGH", "STANDARD"], default: "STANDARD" },
    evidenceSnapshot: { type: snapshotSchema, default: undefined, immutable: true },
    evidence: { type: [attachmentSchema], default: [] },
    messages: { type: [caseMessageSchema], default: [] },
    enforcements: { type: [enforcementSchema], default: [] },
    verdict: { type: String, enum: ["favor_complainant", "favor_reported", "mutual_settlement", "formal_warning", "account_suspended", "dismissed"], default: null },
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
complaintSchema.index({ againstUser: 1, status: 1, priority: 1 });
complaintSchema.index({ booking: 1, status: 1 });

const Complaint = mongoose.model("Complaint", complaintSchema);

export default Complaint;

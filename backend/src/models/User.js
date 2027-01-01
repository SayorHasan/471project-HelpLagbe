
import mongoose from "mongoose";
import {
  SERVICE_CATEGORIES,
  SERVICE_AREAS,
  CHARGE_UNITS,
} from "../utils/serviceOptions.js";
import { normalizeEmail, normalizePhone } from "../utils/identitySignals.js";

const lifecycleHistorySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: [
        "approved",
        "rejected",
        "suspended",
        "reactivated",
        "role_changed",
        "warned",
      ],
      required: true,
    },
    reasonCode: { type: String, trim: true, default: "" },
    reason: { type: String, trim: true, maxlength: 1000, default: "" },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: 1,
      maxlength: 80,
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: 8,
      select: false,
    },

    emailVerified: {
      type: Boolean,
      default: true,
    },

    emailVerificationTokenHash: {
      type: String,
      select: false,
      index: { unique: true, sparse: true },
    },

    emailVerificationExpiresAt: {
      type: Date,
      select: false,
    },

    passwordResetTokenHash: {
      type: String,
      select: false,
      index: { unique: true, sparse: true },
    },

    passwordResetExpiresAt: {
      type: Date,
      select: false,
    },

    tokenVersion: {
      type: Number,
      min: 0,
      default: 0,
    },

    adminLevel: { type:String, enum:["super","operations","support","finance"] },
    role: {
      type: String,
      enum: ["customer", "provider", "admin"],
      default: "customer",
    },

    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: "",
    },
    normalizedEmail: { type: String, select: false },
    normalizedPhone: { type: String, select: false },
    registrationIp: { type: String, select: false },
    lastLoginIp: { type: String, select: false },
    deviceId: { type: String, select: false },
    deviceIds: { type: [String], select: false, default: [] },
    riskFlagged: { type: Boolean, default: false },
    riskReason: { type: String, default: "" },
    riskMatchedIp: { type: String, select: false, default: "" },
    riskFlaggedAt: { type: Date, default: null },

    profileImage: {
      type: String,
      default: "",
    },

    address: {
      type: String,
      trim: true,
      default: "",
    },

    providerVerification: {
      type: String,
      enum: ["not-applicable", "pending", "approved", "rejected"],
      default: "not-applicable",
    },
    lastAdminReminderAt: {
      type: Date,
      default: null,
    },

    phoneProof: {
      type: new mongoose.Schema({
        number: String, sid: String, sentAt: Date, verifiedAt: Date,
      }, { _id: false }),
      select: false,
    },

    verificationDocument: {
      type: new mongoose.Schema(
        {
          storedName: { type: String, required: true },
          originalName: { type: String, required: true },
          mimeType: { type: String, required: true },
          size: { type: Number, required: true },
          uploadedAt: { type: Date, default: Date.now },
        },
        { _id: true }
      ),
      select: false,
      default: undefined,
    },

    appeal: { type: new mongoose.Schema({
      message: String,
      submittedAt: Date,
      decision: String,
      decidedAt: Date,
      suspensionReasonCode: String,
      suspensionReason: String,
    }, { _id: false }), select: false },
    isActive: {
      type: Boolean,
      default: true,
    },
    underReview: { type: Boolean, default: false },
    underReviewReason: { type: String, default: "" },
    warningCount: { type: Number, min: 0, default: 0 },

    lifecycleHistory: {
      type: [lifecycleHistorySchema],
      default: [],
    },

    // ---------- Provider profile fields (Profile Management) ----------
    // These stay empty for customers and admins.

    skills: {
      type: [String],
      default: [],
    },

    experienceYears: {
      type: Number,
      min: 0,
      max: 60,
      default: 0,
    },

    profileViews: {
      type: Number,
      min: 0,
      default: 0,
    },

    serviceCategories: {
      type: [{ type: String, validate: value => SERVICE_CATEGORIES.includes(value) }],
      default: [],
    },

    serviceAreas: {
      type: [{ type: String, validate: value => SERVICE_AREAS.includes(value) }],
      default: [],
    },

    serviceLocation: {
      lat: { type: Number, min: -90, max: 90 },
      lng: { type: Number, min: -180, max: 180 },
    },

    servicePackages: [{
      category: String, tier: String, scope: String, price: Number, minutes: Number,
      instant: Boolean, discountCap: Number, warrantyDays: Number,
    }],
    serviceCharges: {
      type: [
        {
          category: { type: String, validate: value => SERVICE_CATEGORIES.includes(value), required: true },
          amount: { type: Number, min: 0, required: true },
          unit: { type: String, enum: CHARGE_UNITS, default: "per job" },
        },
      ],
      default: [],
    },

    portfolioImages: {
      type: [
        {
          imageUrl: { type: String, required: true },
          caption: { type: String, trim: true, maxlength: 150, default: "" },
          uploadedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({
  role: 1,
  providerVerification: 1,
  isActive: 1,
  experienceYears: -1,
  name: 1,
  _id: 1,
});
userSchema.index({
  role: 1,
  providerVerification: 1,
  isActive: 1,
  serviceCategories: 1,
});
userSchema.index({
  role: 1,
  providerVerification: 1,
  isActive: 1,
  serviceAreas: 1,
});
userSchema.index({ role: 1, providerVerification: 1, createdAt: -1, _id: -1 });
userSchema.index({ role: 1, createdAt: -1, _id: -1 });
userSchema.index({ createdAt: -1, _id: -1 });
userSchema.index({ normalizedEmail: 1 });
userSchema.index({ normalizedPhone: 1 });
userSchema.index({ isActive: 1, riskFlagged: 1, createdAt: -1 });

userSchema.pre("save", function () {
  if (this.isModified("email")) this.normalizedEmail = normalizeEmail(this.email);
  if (this.isModified("phone")) this.normalizedPhone = normalizePhone(this.phone);
});

userSchema.index({ createdAt: -1, role: 1 });
const User = mongoose.model("User", userSchema);

export default User;

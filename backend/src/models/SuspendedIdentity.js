import mongoose from "mongoose";

const suspendedIdentitySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  kind: { type: String, enum: ["email", "phone", "device", "ip"], required: true },
  value: { type: String, required: true, maxlength: 254 },
  active: { type: Boolean, default: true },
  suspendedAt: { type: Date, required: true },
}, { timestamps: true });

suspendedIdentitySchema.index({ userId: 1, kind: 1, value: 1 }, { unique: true });
suspendedIdentitySchema.index({ kind: 1, value: 1, active: 1, suspendedAt: -1 });

export default mongoose.model("SuspendedIdentity", suspendedIdentitySchema);

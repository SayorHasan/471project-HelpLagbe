import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import mongoose from "mongoose";

// Separate collection keeps even the digest out of booking responses and events.
export const JobCode = mongoose.model("JobCode", new mongoose.Schema({
  _id: mongoose.Schema.Types.ObjectId,
  stage: String,
  digest: Buffer,
  attempts: Number,
  issuedAt: Date,
  expiresAt: { type: Date, expires: 0 },
}));

function digest(id, stage, value) {
  return createHmac("sha256", process.env.JWT_SECRET)
    .update('job-code:' + id + ':' + stage + ':' + value).digest();
}

export function newCode(id, stage, now = Date.now()) {
  const value = String(randomInt(1000000)).padStart(6, "0");
  const record = { stage, digest: digest(id, stage, value), attempts: 0,
    issuedAt: new Date(now), expiresAt: new Date(now + 300000) };
  return { value, record };
}

export function checkCode(record, id, stage, value, now = Date.now()) {
  if (!record) return "No active code for booking #" + String(id).slice(-8).toUpperCase() +
    ". Check the booking ID with the customer. If it matches, request a new code.";
  if (record.stage !== stage) return "This code is for a different job stage. Refresh the booking.";
  if (record.expiresAt <= now) return "Code expired. Ask the customer to regenerate it.";
  if (record.attempts >= 5) return "Code locked after five incorrect attempts. Ask for a new code.";
  if (typeof value !== "string" || !/^\d{6}$/.test(value) ||
      !timingSafeEqual(record.digest, digest(id, stage, value))) {
    record.attempts += 1;
    return record.attempts === 5 ? "Code locked. Ask for a new code." :
      "Incorrect code. " + (5 - record.attempts) + " attempts left.";
  }
  return null;
}

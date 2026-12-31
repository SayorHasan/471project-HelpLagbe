import SuspendedIdentity from "../models/SuspendedIdentity.js";
import { getIdentitySignals, SUSPICIOUS_IP_WINDOW_DAYS } from "./identitySignals.js";

export const findRegistrationRisk = async (signals) => {
  const conditions = ["email", "phone", "device", "ip"]
    .filter((kind) => signals[kind])
    .map((kind) => ({ kind, value: signals[kind] }));
  if (!conditions.length) return {};

  const matches = await SuspendedIdentity.find({
    active: true,
    $or: conditions,
  }).select("kind suspendedAt").lean();

  const hard = matches.find((match) => match.kind !== "ip");
  if (hard) return { blocked: hard.kind };

  const cutoff = Date.now() - SUSPICIOUS_IP_WINDOW_DAYS * 86400000;
  const ipMatch = matches.find((match) =>
    match.kind === "ip" && new Date(match.suspendedAt).getTime() >= cutoff
  );
  return ipMatch ? { flaggedIp: signals.ip } : {};
};

export const activateSuspendedIdentities = async (user) => {
  const signals = getIdentitySignals(user);
  if (!signals.length) return;
  const suspendedAt = new Date();
  await SuspendedIdentity.bulkWrite(signals.map(({ kind, value }) => ({
    updateOne: {
      filter: { userId: user._id, kind, value },
      update: { $set: { active: true, suspendedAt } },
      upsert: true,
    },
  })));
};

export const deactivateSuspendedIdentities = (userId) =>
  SuspendedIdentity.updateMany({ userId, active: true }, { $set: { active: false } });

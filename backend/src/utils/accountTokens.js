import crypto from "node:crypto";

export const createAccountToken = () => crypto.randomBytes(32).toString("hex");

export const hashAccountToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

export const isValidAccountToken = (token) =>
  typeof token === "string" && /^[\da-f]{64}$/i.test(token);

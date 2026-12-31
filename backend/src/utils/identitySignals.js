import { isIP } from "node:net";

export const SUSPICIOUS_IP_WINDOW_DAYS = 30;

export const normalizeEmail = (value) => {
  if (typeof value !== "string") return "";
  const email = value.trim().toLowerCase();
  const parts = email.split("@");
  if (parts.length !== 2) return email;
  let [local, domain] = parts;
  if (domain === "googlemail.com") domain = "gmail.com";
  local = local.split("+")[0];
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
};

export const normalizePhone = (value) => {
  if (typeof value !== "string") return "";
  const digits = value.replace(/\D/g, "");
  if (/^8801\d{9}$/.test(digits)) return `0${digits.slice(3)}`;
  if (/^008801\d{9}$/.test(digits)) return `0${digits.slice(5)}`;
  return digits;
};

export const normalizeIp = (value) => {
  if (typeof value !== "string") return "";
  let ip = value.trim().toLowerCase();
  if (ip.startsWith("[") && ip.endsWith("]")) ip = ip.slice(1, -1);
  if (ip.startsWith("::ffff:")) ip = ip.slice(7);
  if (isIP(ip) === 4) return ip;
  if (isIP(ip) === 6) return new URL(`http://[${ip}]`).hostname.slice(1, -1);
  return "";
};

export const getRequestIp = (req) => {
  const forwarded = req?.headers?.["x-forwarded-for"] || req?.get?.("x-forwarded-for");
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return normalizeIp(typeof first === "string" ? first.split(",")[0] : "") ||
    normalizeIp(req?.ip) || normalizeIp(req?.socket?.remoteAddress);
};

export const getDeviceId = (req) => {
  const header = req?.headers?.["x-device-id"] || req?.get?.("x-device-id");
  const value = Array.isArray(header) ? header[0] : header;
  return typeof value === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(value)
    ? value
    : "";
};

export const getIdentitySignals = (user = {}) => {
  const signals = [user.registrationIp, user.lastLoginIp].filter(Boolean)
    .map((value) => ({ kind: "ip", value })).concat([
  ...(user.normalizedEmail || normalizeEmail(user.email)
    ? [{ kind: "email", value: user.normalizedEmail || normalizeEmail(user.email) }] : []),
  ...(user.normalizedPhone || normalizePhone(user.phone)
    ? [{ kind: "phone", value: user.normalizedPhone || normalizePhone(user.phone) }] : []),
  ...[...(Array.isArray(user.deviceIds) ? user.deviceIds : []), user.deviceId]
    .filter(Boolean).map((value) => ({ kind: "device", value })),
  ]);
  return [...new Map(signals.map((signal) => [`${signal.kind}:${signal.value}`, signal])).values()];
};

export const getRegistrationSignals = (email, phone, req) => ({
  email: normalizeEmail(email),
  phone: normalizePhone(phone),
  device: getDeviceId(req),
  ip: getRequestIp(req),
});

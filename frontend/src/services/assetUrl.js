import { API_URL } from "./api";

const API_ORIGIN = new URL(
  import.meta.env.VITE_API_ORIGIN || new URL(API_URL, window.location.origin).origin
).origin;

export const resolveAssetUrl = (path) => {
  if (typeof path !== "string" || !path.trim()) return "";

  const value = path.trim();
  if (/^data:image\//i.test(value)) return value;

  const url = new URL(value, `${API_ORIGIN}/`);
  if (!["http:", "https:"].includes(url.protocol)) return "";

  return url.href;
};

import { SERVICE_AREAS } from "./serviceOptions.js";

const normalizeArea = (area) => {
  if (typeof area !== "string") return "";

  let normalized = area
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");

  const aliases = {
    "puran dhaka": "old dhaka",
    "purana dhaka": "old dhaka",
    "old dhaka": "old dhaka",
    "bashundhara residential area": "bashundhara",
    "bashundhara r a": "bashundhara",
  };
  if (aliases[normalized]) return aliases[normalized];

  if (normalized.startsWith("dhaka ")) normalized = normalized.slice(6);
  if (normalized.endsWith(" dhaka")) normalized = normalized.slice(0, -6);

  return aliases[normalized] || normalized;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactAreaPattern = (normalized) =>
  new RegExp(
    `^${normalized.split(" ").map(escapeRegex).join("[\\s._,/#()\\-]*")}$`,
    "i"
  );

const baseAreaNames = SERVICE_AREAS.map(normalizeArea).sort(
  (first, second) => second.length - first.length
);

export const buildAreaMatchPatterns = (areas) => {
  const values = Array.isArray(areas) ? areas : [areas];
  const patterns = new Map();

  for (const area of values) {
    const normalized = normalizeArea(area);
    if (!normalized) continue;

    const baseArea = baseAreaNames.find(
      (candidate) =>
        normalized === candidate || normalized.startsWith(`${candidate} `)
    );
    const suffix = baseArea
      ? normalized.slice(baseArea.length).trim()
      : "";

    const pattern = exactAreaPattern(normalized);
    patterns.set(pattern.source, pattern);

    if (baseArea && !suffix) {
      const base = baseArea
        .split(" ")
        .map(escapeRegex)
        .join("[\\s._,/#()\\-]+");
      const subAreaPattern = new RegExp(
        `^${base}(?:[\\s._,/#()\\-]*(?:sector[\\s._,/#()\\-]*)?\\d+)?$`,
        "i"
      );
      patterns.set(subAreaPattern.source, subAreaPattern);
    } else if (baseArea && /^(\d+|sector \d+)$/.test(suffix)) {
      const base = exactAreaPattern(baseArea);
      patterns.set(base.source, base);
    }
  }

  return [...patterns.values()];
};

export const buildAreaMatchCondition = (areas) => {
  const patterns = buildAreaMatchPatterns(areas);
  return { $in: patterns };
};

export const areasMatch = (area, providerAreas) => {
  const patterns = buildAreaMatchPatterns(area);
  return patterns.some((pattern) =>
    (providerAreas || []).some(
      (providerArea) =>
        typeof providerArea === "string" &&
        pattern.test(normalizeArea(providerArea))
    )
  );
};

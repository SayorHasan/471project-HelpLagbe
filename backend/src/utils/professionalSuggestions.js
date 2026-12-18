import { SERVICE_CATEGORIES } from "./serviceOptions.js";

const normalize = (value) => value.trim().normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");

export function isValidSuggestionQuery(query) {
  return typeof query === "string" && query.length <= 100;
}

// Categories come from the same catalogue used to validate provider profiles.
// Skills come from active, approved provider profiles in MongoDB.
export function buildProfessionalSuggestions(query, skills = []) {
  if (!isValidSuggestionQuery(query)) return [];
  const prefix = normalize(query);
  if (!prefix) return [];

  const suggestions = [];
  const seen = new Set();
  for (const source of [SERVICE_CATEGORIES, skills]) {
    const matches = source
      .filter((value) => typeof value === "string" && value.length <= 100)
      .map((value) => value.trim())
      .filter((value) => normalize(value).startsWith(prefix))
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    for (const value of matches) {
      const key = normalize(value);
      if (seen.has(key)) continue;
      seen.add(key);
      suggestions.push(value);
      if (suggestions.length === 8) return suggestions;
    }
  }
  return suggestions;
}

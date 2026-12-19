import { SERVICE_CATEGORIES } from "./serviceOptions.js";

// Query strings can arrive as arrays or objects (?category[$ne]=x), which
// Mongo would treat as operators. Accept only plain text, and for category
// only a real service category. An empty value means "no filter".
export const validateSearchFilters = ({ category, area }) => {
  if (category !== undefined) {
    if (typeof category !== "string") {
      return "Service category must be a single text value.";
    }
    if (category.trim() && !SERVICE_CATEGORIES.includes(category.trim())) {
      return "Choose a valid service category.";
    }
  }

  if (area !== undefined) {
    if (typeof area !== "string") {
      return "Area must be a single text value.";
    }
    if (area.length > 100) {
      return "Area must be at most 100 characters.";
    }
  }

  return null;
};

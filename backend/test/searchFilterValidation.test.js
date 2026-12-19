import assert from "node:assert/strict";
import test from "node:test";
import { validateSearchFilters } from "../src/utils/searchFilterValidation.js";

test("valid, empty and missing filters pass", () => {
  assert.equal(validateSearchFilters({}), null);
  assert.equal(validateSearchFilters({ category: "", area: "" }), null);
  assert.equal(validateSearchFilters({ category: "Plumbing", area: "Gulshan 1" }), null);
  assert.equal(validateSearchFilters({ category: " AC Repair " }), null);
});

test("operator objects and arrays are rejected for category and area", () => {
  // Express 5 gives repeated params (?category=a&category=b) as arrays; objects can appear
  // if the query parser is ever switched to "extended", so both are rejected defensively.
  for (const value of [{ $ne: "x" }, ["Plumbing", "Electrical"], ["Plumbing"]]) {
    assert.match(validateSearchFilters({ category: value }), /single text value/);
    assert.match(validateSearchFilters({ area: value }), /single text value/);
  }
});

test("unknown categories and over-long areas are rejected", () => {
  assert.equal(validateSearchFilters({ category: "Wizardry" }), "Choose a valid service category.");
  assert.equal(validateSearchFilters({ area: "a".repeat(101) }), "Area must be at most 100 characters.");
});

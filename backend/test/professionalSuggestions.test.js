import test from "node:test";
import assert from "node:assert/strict";
import {
  buildProfessionalSuggestions,
  isValidSuggestionQuery,
} from "../src/utils/professionalSuggestions.js";

test("suggests Electrical from the first letter", () => {
  assert.deepEqual(buildProfessionalSuggestions("e"), ["Electrical"]);
});

test("suggests only categories and real skills beginning with p", () => {
  assert.deepEqual(
    buildProfessionalSuggestions("p", ["Pipe repair", "Wood polishing", "pLumbing"]),
    ["Painting", "Photography", "Plumbing", "Pipe repair"]
  );
});

test("matches multiple letters, ignoring case, accents and repeated spaces", () => {
  assert.deepEqual(buildProfessionalSuggestions(" AC   r "), ["AC Repair"]);
  assert.deepEqual(buildProfessionalSuggestions("ÉLEC", ["Electrician"]), ["Electrical", "Electrician"]);
});

test("does not match internal substrings or unrelated terms", () => {
  assert.deepEqual(buildProfessionalSuggestions("z"), []);
  assert.deepEqual(buildProfessionalSuggestions("lumb"), []);
});

test("deduplicates skills and limits suggestions", () => {
  const skills = ["electrical", " Electrician ", "ELECTRICIAN",
    ...Array.from({ length: 12 }, (_, i) => "Equipment repair " + i)];
  const result = buildProfessionalSuggestions("e", skills);
  assert.equal(result.length, 8);
  assert.equal(result[0], "Electrical");
  assert.equal(result.filter((x) => x.toLowerCase() === "electrician").length, 1);
});

test("handles empty or invalid query without suggestions", () => {
  for (const query of ["", " ", null, ["p"], { keyword: "p" }, "x".repeat(101)]) {
    assert.deepEqual(buildProfessionalSuggestions(query), []);
  }
  assert.equal(isValidSuggestionQuery("e"), true);
  assert.equal(isValidSuggestionQuery(["e"]), false);
  assert.equal(isValidSuggestionQuery("x".repeat(101)), false);
});

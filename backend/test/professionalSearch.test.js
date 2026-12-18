import test from "node:test";
import assert from "node:assert/strict";
import { editDistance, searchWords, professionalSearchScore, rankProfessionals } from "../src/utils/professionalSearch.js";

const electrical = {
  name: "Noor", skills: ["Wiring", "Electrician"],
  serviceCategories: ["Electrical"], serviceAreas: ["Mirpur"],
};
const plumbing = {
  name: "Rafi", skills: ["Pipe repair"], serviceCategories: ["Plumbing"],
  serviceAreas: ["Dhanmondi"],
};

test("matches user's misspelled electrical keywords", () => {
  for (const query of ["elctric", "electro", "electric", "ELECTRICAL"]) {
    assert.ok(professionalSearchScore(electrical, searchWords(query)) > 0, query);
    assert.equal(professionalSearchScore(plumbing, searchWords(query)), 0, query);
  }
});

test("matches misspelled category even without matching name or skills", () => {
  assert.deepEqual(rankProfessionals([{ serviceCategories: ["Electrical"] }], "elctric").length, 1);
});

test("supports multiple words, including location", () => {
  assert.deepEqual(rankProfessionals([plumbing, electrical], "elctric mirpur"), [electrical]);
  assert.deepEqual(rankProfessionals([plumbing, electrical], "electro dhanmondi"), []);
});

test("exact and partial matches rank before fuzzy matches", () => {
  const electronics = { serviceCategories: ["Electronics"] };
  assert.deepEqual(rankProfessionals([electrical, electronics], "electro"), [electronics, electrical]);
});

test("ignores case and accent, rejects unrelated and very short misspellings", () => {
  assert.deepEqual(searchWords(" ÉLECTRIC! "), ["electric"]);
  assert.equal(editDistance("elctric", "electric"), 1);
  assert.deepEqual(rankProfessionals([electrical], "zebra"), []);
  assert.deepEqual(rankProfessionals([electrical], "xyz"), []);
  assert.deepEqual(rankProfessionals([electrical], "!!!"), []);
});

test("empty keyword keeps the pre-filtered list and its existing order", () => {
  const providers = [plumbing, electrical];
  assert.deepEqual(rankProfessionals(providers, " "), providers);
  assert.deepEqual(rankProfessionals(providers, undefined), providers);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  areasMatch,
  buildAreaMatchCondition,
  buildAreaMatchPatterns,
} from "../src/utils/areaMatching.js";

test("area filters normalize case and punctuation", () => {
  const patterns = buildAreaMatchPatterns("Mirpur-10");

  assert.equal(patterns.some((pattern) => pattern.test("Mirpur 10")), true);
  assert.equal(patterns.some((pattern) => pattern.test("mirpur-10")), true);
  assert.equal(patterns.some((pattern) => pattern.test("Mirpur North")), false);
});

test("broad Dhaka area names match numbered sub-areas in both directions", () => {
  assert.equal(areasMatch("Mirpur 10", ["Mirpur"]), true);
  assert.equal(areasMatch("Mirpur-1", ["Mirpur"]), true);
  assert.equal(areasMatch("Mirpur", ["Mirpur 10"]), true);

  const requestFilter = buildAreaMatchCondition(["Mirpur"]);
  assert.equal(requestFilter.$in.some((pattern) => pattern.test("Mirpur-10")), true);
});

test("known neighborhood aliases map to canonical service areas", () => {
  assert.equal(areasMatch("Puran Dhaka", ["Old Dhaka"]), true);
  assert.equal(areasMatch("Bashundhara R/A", ["Bashundhara"]), true);
});

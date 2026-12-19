import assert from "node:assert/strict";
import test from "node:test";
import { getServiceAreaError } from "../src/utils/serviceAreaValidation.js";
import { SERVICE_AREAS } from "../src/utils/serviceOptions.js";

test("every listed service area is accepted", () => {
  for (const area of SERVICE_AREAS) assert.equal(getServiceAreaError(area), null);
});

test("missing, blank, unknown, padded or non-text areas are rejected", () => {
  for (const area of [undefined, null, "", "   ", "Atlantis", " Gulshan", "gulshan", ["Gulshan"], { $ne: "x" }, 5]) {
    assert.match(getServiceAreaError(area), /Select a service area/);
  }
});

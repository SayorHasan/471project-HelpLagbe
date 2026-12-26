import assert from "node:assert/strict";
import test from "node:test";
import { getServiceAreaError } from "../src/utils/serviceAreaValidation.js";
import { SERVICE_AREAS } from "../src/utils/serviceOptions.js";
import ServiceRequest from "../src/models/ServiceRequest.js";

test("custom neighbourhoods round-trip independently of the provider matching area", async () => {
  const request = new ServiceRequest({ area: "Badda", customArea: "  মধ্য বাড্ডা  " });
  await request.validate(["area", "customArea"]);
  const saved = request.toObject();
  assert.equal(saved.area, "Badda");
  assert.equal(saved.customArea, "মধ্য বাড্ডা");
  request.customArea = "x".repeat(101);
  await assert.rejects(request.validate(["customArea"]), /customArea/);
  request.customArea = "";
  await request.validate(["area", "customArea"]);
  assert.equal(request.area, "Badda");
});

test("every listed service area is accepted", () => {
  for (const area of SERVICE_AREAS) assert.equal(getServiceAreaError(area), null);
});

test("missing, blank, unknown, padded or non-text areas are rejected", () => {
  for (const area of [undefined, null, "", "   ", "Atlantis", " Gulshan", "gulshan", ["Gulshan"], { $ne: "x" }, 5]) {
    assert.match(getServiceAreaError(area), /Select a service area/);
  }
});

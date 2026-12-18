import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import Quotation from "../src/models/Quotation.js";
import { buildProviderMatchFilter } from "../src/utils/providerNotifications.js";

test("provider request matching normalizes area and category case", () => {
  const filter = buildProviderMatchFilter({
    area: "Mirpur",
    category: "AC Repair",
  });

  assert.equal(filter.role, "provider");
  assert.equal(filter.isActive, true);
  assert.equal(filter.providerVerification, "approved");
  assert.equal(filter.serviceAreas.$in.some((pattern) => pattern.test("mirpur")), true);
  assert.equal(
    filter.serviceAreas.$in.some((pattern) => pattern.test("Mirpur North")),
    false
  );
  assert.equal(filter.serviceCategories.test("ac repair"), true);
  assert.equal(filter.serviceCategories.test("Painting"), false);
});

test("provider request matching escapes regular-expression characters", () => {
  const filter = buildProviderMatchFilter({
    area: "Mirpur",
    category: "A.C Repair",
  });

  assert.equal(filter.serviceCategories.test("A.C Repair"), true);
  assert.equal(filter.serviceCategories.test("ABC Repair"), false);
});

test("provider request matching requires an area", () => {
  assert.equal(
    buildProviderMatchFilter({ category: "Plumbing" }),
    null
  );
});

test("cancelled is a valid quotation status", async () => {
  const quotation = new Quotation({
    request: new mongoose.Types.ObjectId(),
    provider: new mongoose.Types.ObjectId(),
    price: 100,
    estimatedDurationMinutes: 60,
    proposal: "Service proposal",
    status: "cancelled",
  });

  await assert.doesNotReject(() => quotation.validate());
});

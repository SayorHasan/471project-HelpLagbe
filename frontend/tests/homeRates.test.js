import test from "node:test";
import assert from "node:assert/strict";
import { formatRate, lowestCharge } from "../src/components/home/rates.js";

test("service starting price uses the lowest matching charge and its own unit", () => {
  const charges = [
    { category: "Plumbing", amount: 750, unit: "per job" },
    { category: "Cleaning", amount: 150, unit: "per hour" },
    { category: "Plumbing", amount: "500", unit: "per hour" },
    { category: "Plumbing", amount: null },
  ];
  assert.equal(formatRate(lowestCharge(charges, "Plumbing")), "From ৳500 per hour");
  assert.equal(formatRate(lowestCharge(charges, "Electrical")), "Quote on request");
  assert.equal(lowestCharge(charges).category, "Cleaning");
});

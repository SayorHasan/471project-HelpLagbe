import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidLocationCoordinates,
  toLocationCoordinates,
} from "../src/utils/locationCoordinates.js";

test("normalizes valid numeric coordinates", () => {
  assert.deepEqual(toLocationCoordinates("23.81", "90.41"), {
    lat: 23.81,
    lng: 90.41,
  });
});

test("rejects missing and out-of-range coordinates", () => {
  assert.equal(toLocationCoordinates("", 90), null);
  assert.equal(toLocationCoordinates(91, 90), null);
  assert.equal(toLocationCoordinates(23, -181), null);
  assert.equal(isValidLocationCoordinates(undefined), false);
  assert.equal(isValidLocationCoordinates({ lat: "23", lng: "90" }), false);
  assert.equal(isValidLocationCoordinates({ lat: null, lng: "" }), false);
});
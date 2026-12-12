import assert from "node:assert/strict";
import test from "node:test";

import {
  dateTimeLocalInZoneToISO,
  formatDateTimeLocalInZone,
} from "../src/utils/timezone.js";

test("converts provider schedule wall time to the configured timezone", () => {
  const isoDate = dateTimeLocalInZoneToISO(
    "2030-01-01T10:00",
    "Asia/Dhaka"
  );

  assert.equal(isoDate, "2030-01-01T04:00:00.000Z");
  assert.equal(
    formatDateTimeLocalInZone(isoDate, "Asia/Dhaka"),
    "2030-01-01T10:00"
  );
});

test("rejects malformed or impossible schedule times", () => {
  assert.throws(
    () => dateTimeLocalInZoneToISO("2030-02-30T10:00", "Asia/Dhaka"),
    RangeError
  );
  assert.throws(
    () => dateTimeLocalInZoneToISO("not-a-date", "Asia/Dhaka"),
    RangeError
  );
});

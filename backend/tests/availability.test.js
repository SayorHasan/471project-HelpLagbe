import assert from "node:assert/strict";
import test from "node:test";

import checkProviderAvailability from "../src/utils/checkProviderAvailability.js";

const createAvailability = (overrides = {}) => ({
  timezone: "Asia/Dhaka",
  holidays: [],
  workingDays: [
    { day: 0, isWorking: false, startTime: "09:00", endTime: "17:00" },
    { day: 1, isWorking: true, startTime: "09:00", endTime: "17:00" },
    { day: 2, isWorking: true, startTime: "09:00", endTime: "17:00" },
    { day: 3, isWorking: true, startTime: "09:00", endTime: "17:00" },
    { day: 4, isWorking: true, startTime: "09:00", endTime: "17:00" },
    { day: 5, isWorking: true, startTime: "09:00", endTime: "17:00" },
    { day: 6, isWorking: false, startTime: "09:00", endTime: "17:00" },
  ],
  unavailablePeriods: [],
  ...overrides,
});

test("accepts a booking fully inside working hours", () => {
  const result = checkProviderAvailability(
    createAvailability(),
    new Date("2030-01-01T03:30:00.000Z"),
    new Date("2030-01-01T04:30:00.000Z")
  );

  assert.equal(result.available, true);
});

test("accepts a Dhaka-local 9 AM booking even though it is stored as UTC", () => {
  const result = checkProviderAvailability(
    createAvailability(),
    new Date("2030-01-01T03:00:00.000Z"),
    new Date("2030-01-01T06:51:00.000Z")
  );

  assert.equal(result.available, true);
});

test("rejects a booking outside working hours", () => {
  const result = checkProviderAvailability(
    createAvailability(),
    new Date("2030-01-01T02:30:00.000Z"),
    new Date("2030-01-01T03:30:00.000Z")
  );

  assert.equal(result.available, false);
  assert.equal(
    result.message,
    "Booking time is outside the provider's working hours."
  );
});

test("rejects holidays", () => {
  const result = checkProviderAvailability(
    createAvailability({ holidays: ["2030-01-01"] }),
    new Date("2030-01-01T03:30:00.000Z"),
    new Date("2030-01-01T04:30:00.000Z")
  );

  assert.equal(result.available, false);
  assert.equal(result.message, "Provider is unavailable on this holiday.");
});

test("rejects unavailable period overlaps", () => {
  const result = checkProviderAvailability(
    createAvailability({
      unavailablePeriods: [
        {
          startDate: new Date("2030-01-01T04:00:00.000Z"),
          endDate: new Date("2030-01-01T05:00:00.000Z"),
        },
      ],
    }),
    new Date("2030-01-01T03:30:00.000Z"),
    new Date("2030-01-01T04:30:00.000Z")
  );

  assert.equal(result.available, false);
  assert.equal(
    result.message,
    "Provider has an unavailable period during this time."
  );
});

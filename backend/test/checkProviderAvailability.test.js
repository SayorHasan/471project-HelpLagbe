import assert from "node:assert/strict";
import test from "node:test";
import checkProviderAvailability, {
  BOOKING_SCHEDULE_POLICY,
} from "../src/utils/checkProviderAvailability.js";

const availability = {
  timezone: "Asia/Dhaka",
  workingDays: Array.from({ length: 7 }, (_, day) => ({
    day,
    isWorking: true,
    startTime: "09:00",
    endTime: "17:00",
  })),
  holidays: [],
  unavailablePeriods: [],
};

test("availability includes the local working window and same-day policy", () => {
  const result = checkProviderAvailability(
    availability,
    new Date("2026-12-19T03:00:00.000Z"),
    new Date("2026-12-19T04:00:00.000Z")
  );

  assert.equal(result.available, true);
  assert.match(result.workingWindowLabel, /09:00–17:00 \(Asia\/Dhaka\)$/);
  assert.equal(result.policy, BOOKING_SCHEDULE_POLICY);
});

test("unavailable bookings still report the working window for the requested day", () => {
  const result = checkProviderAvailability(
    availability,
    new Date("2026-12-19T02:00:00.000Z"),
    new Date("2026-12-19T03:00:00.000Z")
  );

  assert.equal(result.available, false);
  assert.match(result.message, /outside the provider's working hours/);
  assert.match(result.workingWindowLabel, /09:00–17:00/);
  assert.equal(result.policy, BOOKING_SCHEDULE_POLICY);
});

test("cross-day bookings remain unavailable and expose the start-day hours", () => {
  const result = checkProviderAvailability(
    availability,
    new Date("2026-12-19T16:30:00.000Z"),
    new Date("2026-12-19T18:00:00.000Z")
  );

  assert.equal(result.available, false);
  assert.match(result.message, /beyond the provider's working day/);
  assert.match(result.workingWindowLabel, /09:00–17:00/);
});

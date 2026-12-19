import assert from "node:assert/strict";
import test from "node:test";
import checkProviderAvailability, {
  NO_SCHEDULE_MESSAGE,
} from "../src/utils/checkProviderAvailability.js";
import { isScheduleConfigured } from "../src/utils/scheduleSetup.js";

test("a schedule counts as set up only after the provider has saved it", () => {
  assert.equal(isScheduleConfigured(null), false);
  assert.equal(isScheduleConfigured(undefined), false);
  assert.equal(isScheduleConfigured({ bookingVersion: 0 }), false);
  assert.equal(isScheduleConfigured({}), false);
  assert.equal(isScheduleConfigured({ bookingVersion: 1 }), true);
});

test("a provider with no schedule gets a plain-language reason", () => {
  const result = checkProviderAvailability(null, new Date(), new Date());

  assert.equal(result.available, false);
  assert.equal(result.message, NO_SCHEDULE_MESSAGE);
  assert.match(result.message, /has not set their working hours yet/);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  buildConflictMessage,
  findBookingConflicts,
} from "../src/utils/availabilityBookingConflicts.js";

// 2027-01-11 is a Monday (day 1). 10:00 Asia/Dhaka = 04:00Z.
const booking = {
  _id: "b1",
  jobTitle: "Fix tap",
  startTime: new Date("2027-01-11T04:00:00Z"),
  endTime: new Date("2027-01-11T05:00:00Z"),
};
const days = (overrides = {}) =>
  Array.from({ length: 7 }, (_, day) => ({
    day, isWorking: true, startTime: "09:00", endTime: "17:00", ...(overrides[day] || {}),
  }));
const schedule = (extra = {}) => ({ workingDays: days(), holidays: [], unavailablePeriods: [], ...extra });

test("a schedule that still covers the booking has no conflicts", () => {
  assert.deepEqual(findBookingConflicts({ proposedSchedule: schedule(), bookings: [booking] }), []);
});

test("a holiday on the booking date conflicts", () => {
  const conflicts = findBookingConflicts({
    proposedSchedule: schedule({ holidays: ["2027-01-11"] }),
    bookings: [booking],
  });
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].reason, "Provider is unavailable on this holiday.");
  assert.equal(conflicts[0].when, "11 Jan 2027, 10:00–11:00");
});

test("turning the weekday off, shrinking hours, or blocking a period conflicts", () => {
  const off = schedule({ workingDays: days({ 1: { isWorking: false } }) });
  const late = schedule({ workingDays: days({ 1: { startTime: "12:00" } }) });
  const blocked = schedule({
    unavailablePeriods: [{ startDate: new Date("2027-01-11T00:00:00Z"), endDate: new Date("2027-01-12T00:00:00Z") }],
  });
  for (const proposedSchedule of [off, late, blocked]) {
    assert.equal(findBookingConflicts({ proposedSchedule, bookings: [booking] }).length, 1);
  }
});

test("only conflicting bookings are reported and the message is readable", () => {
  const other = { ...booking, _id: "b2", startTime: new Date("2027-01-12T04:00:00Z"), endTime: new Date("2027-01-12T05:00:00Z") };
  const conflicts = findBookingConflicts({
    proposedSchedule: schedule({ holidays: ["2027-01-11"] }),
    bookings: [booking, other],
  });
  assert.deepEqual(conflicts.map((c) => c.bookingId), ["b1"]);
  assert.match(buildConflictMessage(conflicts), /conflicts with 1 confirmed booking, for example "Fix tap" on 11 Jan 2027, 10:00–11:00/);
});

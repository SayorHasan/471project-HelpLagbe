import assert from "node:assert/strict";
import test from "node:test";
import { customerBookingCount, customerBookingFilters, filterCustomerBookings } from "../src/components/workspaceFormat.js";

const bookings = [
  { _id: "1", status: "confirmed", startTime: "2026-06-01T10:00:00Z", request: { title: "Cleaning" } },
  { _id: "2", status: "completed", startTime: "2026-06-02T10:00:00Z", request: { title: "Repairs" } },
  { _id: "3", status: "completed", startTime: "2026-06-03T10:00:00Z", request: { title: "Cleaning" } },
  { _id: "4", status: "cancelled", startTime: "2026-06-04T10:00:00Z", request: { title: "Cleaning" } },
  { _id: "5", status: "in-progress", startTime: "2026-06-05T10:00:00Z", request: { title: "Cleaning" } },
];
const emptyFilters = { q: "", from: "", to: "" };

test("All shows bookings in every status and has a count for the status tab", () => {
  assert.equal(customerBookingFilters.at(-1).id, "all");
  assert.equal(customerBookingCount(bookings, "all"), 5);
  assert.deepEqual(filterCustomerBookings(bookings, emptyFilters, "all").map(booking => booking._id), ["1", "2", "3", "4", "5"]);
  assert.deepEqual(filterCustomerBookings(bookings, emptyFilters, "completed").map(booking => booking._id), ["3", "2"]);
  assert.equal(customerBookingCount(bookings, "upcoming"), 1);
});

test("All still respects search and date filters and clearing them restores all bookings", () => {
  assert.deepEqual(filterCustomerBookings(bookings, { q: "cleaning", from: "2026-06-03", to: "2026-06-04" }, "all").map(booking => booking._id), ["3", "4"]);
  assert.deepEqual(filterCustomerBookings(bookings, { q: "missing", from: "", to: "" }, "all"), []);
  assert.deepEqual(filterCustomerBookings(bookings, emptyFilters, "all"), bookings);
});

import { DateTime } from "luxon";
import checkProviderAvailability from "./checkProviderAvailability.js";

// Returns the upcoming confirmed bookings that would no longer fit the
// provider's schedule if `proposedSchedule` were saved. It reuses the same
// rule that is applied when a customer hires, so the two can never disagree.
export const findBookingConflicts = ({
  proposedSchedule,
  bookings,
  timezone = "Asia/Dhaka",
}) =>
  bookings
    .map((booking) => ({
      booking,
      result: checkProviderAvailability(
        { ...proposedSchedule, timezone },
        booking.startTime,
        booking.endTime
      ),
    }))
    .filter(({ result }) => !result.available)
    .map(({ booking, result }) => ({
      bookingId: booking._id,
      jobTitle: booking.jobTitle || booking.jobCategory || "Booking",
      when: `${DateTime.fromJSDate(new Date(booking.startTime), { zone: timezone }).toFormat(
        "d LLL yyyy, HH:mm"
      )}–${DateTime.fromJSDate(new Date(booking.endTime), { zone: timezone }).toFormat("HH:mm")}`,
      reason: result.message,
    }));

export const buildConflictMessage = (conflicts) => {
  const first = conflicts[0];
  const count = conflicts.length;
  return (
    `This schedule conflicts with ${count} confirmed booking${count === 1 ? "" : "s"}, ` +
    `for example "${first.jobTitle}" on ${first.when} (${first.reason.replace(/\.$/, "")}). ` +
    "Cancel or complete those bookings first, or choose a different schedule."
  );
};

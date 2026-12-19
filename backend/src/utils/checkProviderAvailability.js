
import { DateTime } from "luxon";

export const BOOKING_SCHEDULE_POLICY =
  "Bookings must start and finish within the provider's working hours on the same calendar day.";

export const NO_SCHEDULE_MESSAGE =
  "This professional has not set their working hours yet, so they cannot be hired right now.";

const makeResult = (available, message, workingWindow = null) => ({
  available,
  message,
  policy: BOOKING_SCHEDULE_POLICY,
  workingWindow,
  workingWindowLabel: workingWindow
    ? `${workingWindow.dayLabel}: ${workingWindow.startTime}–${workingWindow.endTime} (${workingWindow.timezone})`
    : null,
});

// Check whether a provider is available for the entire booking period.
const checkProviderAvailability = (
  availability,
  startTime,
  endTime
) => {
  if (!availability) {
    return makeResult(false, NO_SCHEDULE_MESSAGE);
  }

  const timezone = availability.timezone || "Asia/Dhaka";

  const start = DateTime.fromJSDate(new Date(startTime), {
    zone: timezone,
  });

  const end = DateTime.fromJSDate(new Date(endTime), {
    zone: timezone,
  });

  if (
    !start.isValid ||
    !end.isValid ||
    end.toMillis() <= start.toMillis()
  ) {
    return makeResult(false, "Invalid booking time.");
  }

  const bookingDate = start.toISODate();
  const dayOfWeek = start.weekday % 7;
  const workingDays = Array.isArray(availability.workingDays)
    ? availability.workingDays
    : [];
  const workingDay = workingDays.find((day) => day.day === dayOfWeek);
  const workingWindow = workingDay
    ? {
        date: bookingDate,
        dayLabel: start.toFormat("cccc, d LLL"),
        startTime: workingDay.startTime,
        endTime: workingDay.endTime,
        timezone,
        isWorking: workingDay.isWorking,
      }
    : null;

  // This schedule supports bookings within a single local calendar day.
  if (start.toISODate() !== end.toISODate()) {
    return makeResult(
      false,
      "Bookings cannot extend beyond the provider's working day.",
      workingWindow
    );
  }

  // Check holidays.
  const holidays = Array.isArray(availability.holidays)
    ? availability.holidays
    : [];

  if (holidays.includes(bookingDate)) {
    return makeResult(
      false,
      "Provider is unavailable on this holiday.",
      workingWindow
    );
  }

  if (!workingDay || !workingDay.isWorking) {
    return makeResult(
      false,
      "Provider does not work on this day.",
      workingWindow
    );
  }

  // Convert working hours into timezone-aware DateTime values.
  const workStart = DateTime.fromISO(
    `${bookingDate}T${workingDay.startTime}`,
    { zone: timezone }
  );

  const workEnd = DateTime.fromISO(
    `${bookingDate}T${workingDay.endTime}`,
    { zone: timezone }
  );

  if (
    !workStart.isValid ||
    !workEnd.isValid ||
    workEnd <= workStart
  ) {
    return makeResult(
      false,
      "Provider's working hours are invalid.",
      workingWindow
    );
  }

  // Booking must fit completely within working hours.
  if (start < workStart || end > workEnd) {
    return makeResult(
      false,
      "Booking time is outside the provider's working hours.",
      workingWindow
    );
  }

  // Check unavailable periods for overlapping dates and times.
  const unavailablePeriods = Array.isArray(availability.unavailablePeriods)
    ? availability.unavailablePeriods
    : [];

  const hasUnavailableConflict = unavailablePeriods.some(
    (period) => {
      const unavailableStart = new Date(period.startDate);
      const unavailableEnd = new Date(period.endDate);

      return (
        unavailableStart < end.toJSDate() &&
        unavailableEnd > start.toJSDate()
      );
    }
  );

  if (hasUnavailableConflict) {
    return makeResult(
      false,
      "Provider has an unavailable period during this time.",
      workingWindow
    );
  }

  return makeResult(
    true,
    "Provider is available for this booking.",
    workingWindow
  );
};

export default checkProviderAvailability;

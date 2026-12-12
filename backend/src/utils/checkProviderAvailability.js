
import { DateTime } from "luxon";

// Check whether a provider is available for the entire booking period.
const checkProviderAvailability = (
  availability,
  startTime,
  endTime
) => {
  if (!availability) {
    return {
      available: false,
      message: "Provider availability schedule was not found.",
    };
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
    return {
      available: false,
      message: "Invalid booking time.",
    };
  }

  // This schedule supports bookings within a single local calendar day.
  if (start.toISODate() !== end.toISODate()) {
    return {
      available: false,
      message: "Bookings cannot extend beyond the provider's working day.",
    };
  }

  const bookingDate = start.toISODate();
  const dayOfWeek = start.weekday % 7;

  // Check holidays.
  const holidays = Array.isArray(availability.holidays)
    ? availability.holidays
    : [];

  if (holidays.includes(bookingDate)) {
    return {
      available: false,
      message: "Provider is unavailable on this holiday.",
    };
  }

  // Find the provider's schedule for this weekday.
  const workingDays = Array.isArray(availability.workingDays)
    ? availability.workingDays
    : [];

  const workingDay = workingDays.find(
    (day) => day.day === dayOfWeek
  );

  if (!workingDay || !workingDay.isWorking) {
    return {
      available: false,
      message: "Provider does not work on this day.",
    };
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
    return {
      available: false,
      message: "Provider's working hours are invalid.",
    };
  }

  // Booking must fit completely within working hours.
  if (start < workStart || end > workEnd) {
    return {
      available: false,
      message: "Booking time is outside the provider's working hours.",
    };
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
    return {
      available: false,
      message: "Provider has an unavailable period during this time.",
    };
  }

  return {
    available: true,
    message: "Provider is available for this booking.",
  };
};

export default checkProviderAvailability;

// GET /availability/me creates default hours the first time a provider opens
// the Schedule page, so "a record exists" does not mean the provider chose
// their hours. Every real save increments bookingVersion, so a version above
// zero means the provider has saved (or been booked on) their schedule.
export const isScheduleConfigured = (availability) =>
  Number(availability?.bookingVersion) > 0;

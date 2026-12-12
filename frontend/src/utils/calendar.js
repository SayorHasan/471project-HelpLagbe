const escapeCalendarText = (value) =>
  String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");

const calendarDateTime = (date) =>
  new Date(date).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export const downloadBookingCalendar = (booking) => {
  const request = booking.request || {};
  const title =
    booking.jobTitle ||
    request.title ||
    booking.jobCategory ||
    request.category ||
    "HelpLagbe service booking";
  const address = booking.serviceAddress || request.address || "";
  const description = [
    `Professional: ${booking.provider?.name || "HelpLagbe provider"}`,
    booking.serviceArea || request.area
      ? `Service area: ${booking.serviceArea || request.area}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
  const content = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HelpLagbe//Booking Portal//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${booking._id}@helplagbe.com`,
    `DTSTAMP:${calendarDateTime(new Date())}`,
    `DTSTART:${calendarDateTime(booking.startTime)}`,
    `DTEND:${calendarDateTime(booking.endTime)}`,
    `SUMMARY:${escapeCalendarText(title)}`,
    `LOCATION:${escapeCalendarText(address)}`,
    `DESCRIPTION:${escapeCalendarText(description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const file = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const fileUrl = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = fileUrl;
  link.download = `helplagbe-booking-${String(booking._id).replace(/[^a-z0-9-]/gi, "")}.ics`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
};

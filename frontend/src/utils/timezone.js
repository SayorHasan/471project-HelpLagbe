const getParts = (date, timeZone) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map(({ type, value }) => [type, value])
  );

export const formatDateTimeLocalInZone = (value, timeZone) => {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";

  const parts = getParts(date, timeZone);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
};

export const dateTimeLocalInZoneToISO = (value, timeZone) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) {
    throw new RangeError("Enter a valid date and time.");
  }

  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const requestedLocalTime = Date.UTC(year, month - 1, day, hour, minute);
  const normalizedDate = new Date(requestedLocalTime);
  if (
    normalizedDate.getUTCFullYear() !== year ||
    normalizedDate.getUTCMonth() !== month - 1 ||
    normalizedDate.getUTCDate() !== day ||
    normalizedDate.getUTCHours() !== hour ||
    normalizedDate.getUTCMinutes() !== minute
  ) {
    throw new RangeError("Enter a valid date and time.");
  }

  let utcTime = requestedLocalTime;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = getParts(new Date(utcTime), timeZone);
    const representedLocalTime = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute)
    );
    const correction = requestedLocalTime - representedLocalTime;
    if (correction === 0) break;
    utcTime += correction;
  }

  if (formatDateTimeLocalInZone(new Date(utcTime), timeZone) !== value) {
    throw new RangeError("This date and time does not exist in the selected timezone.");
  }

  return new Date(utcTime).toISOString();
};

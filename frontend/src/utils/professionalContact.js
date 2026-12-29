// Workspace access is restricted to an active, confirmed booking.
export function activeBookingByProvider(bookings = []) {
  const result = new Map();
  const active = bookings.filter((booking) =>
    ["confirmed", "in-progress"].includes(booking.status));
  active.sort((a, b) => Number(b.status === "in-progress") - Number(a.status === "in-progress") ||
    new Date(a.startTime) - new Date(b.startTime));
  for (const booking of active) {
    const providerId = String(booking.provider?._id || booking.provider || "");
    if (providerId && !result.has(providerId)) result.set(providerId, String(booking._id));
  }
  return result;
}

export function directRequestPath(providerId, category = "", area = "", visit = {}) {
  const params = new URLSearchParams({ provider: providerId });
  if (category) params.set("category", category);
  if (area) params.set("area", area);
  if (visit.tier) params.set("tier", visit.tier);
  if (visit.start) {
    params.set("start", visit.start);
    params.set("duration", visit.duration || "60");
  }
  return `/customer/requests/new?${params}`;
}

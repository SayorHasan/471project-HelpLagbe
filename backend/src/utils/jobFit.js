import { isValidLocationCoordinates } from "./locationCoordinates.js";

export function km(a, b) {
  if (!a || !b || !isValidLocationCoordinates(a) || !isValidLocationCoordinates(b)) return null;
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat-a.lat)*rad/2)**2 +
    Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lng-a.lng)*rad/2)**2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function reachable(schedule, provider, request) {
  if (schedule?.online === false) return false;
  if (!schedule?.radiusKm) return true;
  const distance = km(provider?.serviceLocation, request.coordinates);
  return distance !== null && distance <= schedule.radiusKm;
}

const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" });

export function conflicts(schedule, bookings, start, end) {
  const gap = (schedule?.bufferMinutes || 0) * 60000;
  let count = 0;
  for (const b of [...bookings, ...(schedule?.revisitSlots || [])]) {
    const from = new Date(b.startTime);
    if (b.status === "cancelled") continue;
    if (schedule?.dailyLimit && day.format(from) === day.format(start) && ++count >= schedule.dailyLimit) return true;
    if (b.status !== "completed" && +from < +end + gap && +new Date(b.endTime) > +start - gap) return true;
  }
  return false;
}

// Missing history carries neutral credit. A listed category is a prerequisite.
export function score(provider, request, stats) {
  const description = (request.title + " " + request.description).toLowerCase();
  const skill = provider.skills?.some(s => s.trim() && description.includes(s.trim().toLowerCase()));
  const distance = km(provider.serviceLocation, request.coordinates);
  const charge = provider.serviceCharges?.find(c => c.category === request.category && c.unit === "per job")?.amount;
  const price = request.budget && charge ? Math.min(1, request.budget / charge) : 0.5;
  return 25 * (skill ? 1 : 0.75) + 20 * (distance == null ? 0.5 : 1 / (1 + distance / 5)) +
    20 * ((stats.rating ?? 2.5) / 5) + 15 * (stats.completion ?? 0.5) +
    10 * (stats.minutes == null ? 0.5 : 60 / (60 + stats.minutes)) + 10 * price;
}

export function shortlist(rows) {
  const sorted = [...rows].sort((a,b) => b.score - a.score || String(a._id).localeCompare(String(b._id)));
  const top = sorted.slice(0, 5);
  const newcomer = sorted.find(p => p.jobs < 3);
  if (newcomer && !top.includes(newcomer)) top[4] = newcomer;
  return top;
}

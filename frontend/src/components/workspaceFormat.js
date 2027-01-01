export const taka = value => "৳" + Number(value || 0).toLocaleString("en-BD",{ maximumFractionDigits:2 });
export function matchesBooking(job, filter) {
  const date = new Date(+new Date(job.startTime)+21600000).toISOString().slice(0,10);
  return (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to) &&
    [job._id,job.customer?.name,job.provider?.name,job.jobTitle,job.jobCategory,job.serviceArea,job.request?.title]
      .some(value => String(value || "").toLowerCase().includes(filter.q.trim().toLowerCase()));
}

export const customerBookingFilters = [
  { id: "upcoming", status: "confirmed", label: "Upcoming" },
  { id: "in-progress", status: "in-progress", label: "In Progress" },
  { id: "completed", status: "completed", label: "Completed Bookings" },
  { id: "cancelled", status: "cancelled", label: "Cancelled Bookings" },
  { id: "all", label: "All Bookings" },
];

export function customerBookingCount(bookings, filter) {
  return bookings.filter(booking => customerBookingMatchesStatus(booking, filter)).length;
}

function customerBookingMatchesStatus(booking, filter) {
  const option = customerBookingFilters.find(item => item.id === filter);
  return Boolean(option && (!option.status || booking.status === option.status));
}

export function filterCustomerBookings(bookings, filters, activeFilter) {
  return bookings.filter(booking => matchesBooking(booking, filters) && customerBookingMatchesStatus(booking, activeFilter))
    .sort((bookingA, bookingB) => {
      const startA = new Date(bookingA.startTime).getTime();
      const startB = new Date(bookingB.startTime).getTime();
      if (!Number.isFinite(startA)) return 1;
      if (!Number.isFinite(startB)) return -1;
      return activeFilter === "completed" || activeFilter === "cancelled" ? startB - startA : startA - startB;
    });
}

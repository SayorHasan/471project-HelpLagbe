export const taka = value => "৳" + Number(value || 0).toLocaleString("en-BD",{ maximumFractionDigits:2 });
export function matchesBooking(job, filter) {
  const date = new Date(+new Date(job.startTime)+21600000).toISOString().slice(0,10);
  return (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to) &&
    [job._id,job.customer?.name,job.provider?.name,job.jobTitle,job.jobCategory,job.serviceArea,job.request?.title]
      .some(value => String(value || "").toLowerCase().includes(filter.q.trim().toLowerCase()));
}

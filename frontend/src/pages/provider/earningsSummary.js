export const dateOf = b => b.paymentPaidAt || b.cashConfirmedAt || b.startTime;
export const amountOf = b => b.paymentStatus === "paid" ? b.paymentAmount ?? b.agreedPrice : b.agreedPrice;
const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "Asia/Dhaka" });

// Use integer poisha and a Dhaka-local calendar date for every tile.
export function earningsSummary(jobs, today) {
  let daily = 0, monthly = 0, available = 0;
  let paid = 0, due = 0, refunded = 0, payouts = 0, fees = 0;
  const months = {};
  for (let i = 0; i < 6; i++) {
    months[month.format(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1))] = 0;
  }
  for (const job of jobs) {
    if (job.status !== "completed") continue;
    const amount = Math.round(amountOf(job) * 100);
    if (job.paymentStatus !== "paid") { due += amount; continue; }
    if (job.refund?.status === "refunded") refunded += amount;
    const local = new Date(+new Date(dateOf(job)) + 6 * 3600000).toISOString();
    if (job.refund?.status !== "refunded") {
      if (local.slice(0, 10) === today.toISOString().slice(0, 10)) daily += amount;
      if (local.slice(0, 7) === today.toISOString().slice(0, 7)) monthly += amount;
      if (["card", "sslcommerz"].includes(job.paymentMethod) && !job.payout &&
          !["requested", "approved"].includes(job.refund?.status)) available += amount;
    }
    if (job.payout?.status === "paid") {
      payouts += Math.round(job.payout.amount * 100);
      fees += Math.round(job.payout.commission * 100);
    }
    paid += amount;
    const key = month.format(new Date(dateOf(job)));
    if (Object.hasOwn(months, key)) months[key] += amount;
  }
  return { daily, monthly, available, paid, due, refunded, payouts, fees, months };
}

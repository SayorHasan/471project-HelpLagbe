import FinanceActions from "../booking/FinanceActions";
import { T } from "../../Language";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getProviderBookings } from "../../services/bookingService";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import "../booking/actions.css";
import "./earnings.css";

const money = amount => "৳" + amount.toLocaleString("en-BD", { maximumFractionDigits: 2 });
const dateOf = b => b.paymentPaidAt || b.cashConfirmedAt || b.startTime;
const amountOf = b => b.paymentStatus === "paid" ? b.paymentAmount ?? b.agreedPrice : b.agreedPrice;
const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "Asia/Dhaka" });

export default function Earnings() {
  const socket = useRealtimeSocket();
  const [today] = useState(() => new Date(Date.now() + 6 * 3600000));
  const [revision, setRevision] = useState(0);
  const [jobs, setJobs] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let version = 0;
    async function load() {
      const id = ++version;
      try {
        const { bookings } = await getProviderBookings();
        if (id !== version) return;
        setJobs(bookings.filter(b => b.status === "completed")
          .sort((a,b) => new Date(dateOf(b)) - new Date(dateOf(a))));
        setError(false);
      } catch { if (version === id) setError(true); }
    }
    load();
    socket?.on("booking:updated", load);
    socket?.on("connect", load);
    return () => {
      version++;
      socket?.off("booking:updated", load);
      socket?.off("connect", load);
    };
  }, [socket, revision]);
  if (error) return <p role="alert">Could not load earnings.</p>;
  if (!jobs) return <p>Loading earnings…</p>;
  let paid = 0, due = 0, refunded = 0, payouts = 0, fees = 0;
  const months = {};
  for (let i = 0; i < 6; i++) {
    months[month.format(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1))] = 0;
  }
  for (const job of jobs) {
    const amount = Math.round(amountOf(job) * 100);
    if (job.paymentStatus !== "paid") { due += amount; continue; }
    if (job.refund?.status === "refunded") refunded += amount;
    if (job.payout?.status === "paid") {
      payouts += Math.round(job.payout.amount * 100);
      fees += Math.round(job.payout.commission * 100);
    }
    paid += amount;
    const key = month.format(new Date(dateOf(job)));
    if (Object.hasOwn(months, key)) months[key] += amount;
  }
  return <div className="earnings">
    <section className="job-tools">
      <h2><T>Gross earnings</T></h2>
      <p><T>Completed bookings only. Cash counts after receipt is confirmed.</T></p>
      <div><span><T>Payments received</T></span><strong>{money(paid / 100)}</strong></div>
      <div><span><T>Refunded</T></span><strong>{money(refunded / 100)}</strong></div>
      <div><span><T>Commission</T></span><strong>{money(fees / 100)}</strong></div>
      <div><span><T>Payouts received</T></span><strong>{money(payouts / 100)}</strong></div>
      <div><span><T>Awaiting payment</T></span><strong>{money(due / 100)}</strong></div>
    </section>
    <section className="job-tools">
      <h2><T>Monthly payments</T></h2>
      {Object.entries(months).map(([label, value]) => <div key={label}>
        <span>{label}</span>
        <progress aria-label={label} value={value} max={Math.max(1, ...Object.values(months))} />
        <strong>{money(value / 100)}</strong>
      </div>)}
    </section>
    <section className="job-tools">
      <h2><T>Withdrawals and refunds</T></h2>
      <p><T>Cash payments go directly to you.</T></p>
      {jobs.filter(job => job.paymentStatus === "paid" && (job.paymentMethod !== "cash" || job.refund)).map(job =>
        <article key={job._id}>
          <strong>{job.jobTitle} · {money(amountOf(job))} · #{job._id.slice(-8)}</strong>
          <FinanceActions job={job} role="provider" refresh={() => setRevision(value => value + 1)} />
        </article>)}
      <h2><T>Transaction history</T></h2>
      {!jobs.length && <p><T>No completed jobs yet.</T></p>}
      {jobs.map(job => <Link key={job._id} to={"/provider/bookings/" + job._id}>
        <span>{job.jobTitle || job.request?.title} • {job.customer?.name}</span>
        <small>{new Date(dateOf(job)).toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka" })} • <T>{job.paymentMethod}</T> <T>{job.paymentStatus}</T></small>
        <strong>{money(amountOf(job))} →</strong>
      </Link>)}
    </section>
  </div>;
}

import {
  ArrowDown, ArrowUpRight, CalendarDays, ChartColumn, CheckCheck, Clock3,
  Info, ReceiptText, Search, Sunrise, Wallet,
} from "lucide-react";
import FinanceActions from "../booking/FinanceActions";
import { T } from "../../Language";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getProviderBookings } from "../../services/bookingService";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import "../booking/actions.css";
import "./earnings.css";

const money = amount => "৳" + amount.toLocaleString("en-BD", { maximumFractionDigits: 2 });
import { amountOf, dateOf, earningsSummary } from "./earningsSummary";
export default function Earnings() {
  const socket = useRealtimeSocket();
  const [today, setToday] = useState(() => new Date(Date.now() + 6 * 3600000));
  useEffect(() => {
    const timer = setInterval(() => setToday(new Date(Date.now() + 6 * 3600000)), 60000);
    return () => clearInterval(timer);
  }, []);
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
  if (error) return <div className="job-tools" role="alert"><T>Could not load earnings.</T><button onClick={() => {setError(false); setRevision(v => v + 1);}}><T>Retry</T></button></div>;
  if (!jobs) return <p className="workspace-skeleton" role="status"><T>Loading earnings…</T></p>;
  const { daily, monthly, available, paid, due, refunded, payouts, fees, months } = earningsSummary(jobs, today);
  const transfers = jobs.filter(job => job.paymentStatus === "paid" && (job.paymentMethod !== "cash" || job.refund));
  return <div className="earnings">
    <header className="income-heading">
      <h2><T>Earnings overview</T></h2>
      <details>
        <summary><Info size={16}/><T>How totals work</T></summary>
        <p><T>Dhaka time. Today and this month exclude refunds. Other totals are all-time. Available balance is eligible online payments before commission.</T></p>
      </details>
    </header>
    <section className="income-summary">
      <div className="income-wallet">
        <span><Wallet size={20}/><T>Available balance</T></span>
        <strong>{money(available / 100)}</strong>
        <small><T>Eligible online payments before commission</T></small>
        <button onClick={() => document.getElementById("income-transfers").focus()}>
          <T>Withdrawals and refunds</T><ArrowDown size={16}/>
        </button>
      </div>
      <div className="income-tiles">
        {[
          ["Today’s earnings", daily, Sunrise], ["Monthly earnings", monthly, CalendarDays],
          ["Pending payments", due, Clock3], ["Completed jobs", null, CheckCheck],
        ].map(([label, amount, Icon]) => <div key={label}>
          <Icon size={19} aria-hidden="true"/>
          <span><T>{label}</T></span><strong>{amount == null ? jobs.length : money(amount / 100)}</strong>
        </div>)}
      </div>
    </section>
    <div className="income-analysis">
      <PaymentChart months={months}/>
      <section className="income-panel">
        <h2><ReceiptText size={19}/><T>Gross earnings</T></h2>
        <dl className="income-breakdown">
          {[["Payments received",paid],["Refunded",refunded],["Platform commission",fees],
            ["Payouts received",payouts],["Awaiting payment",due]].map(([key,value]) =>
            <div key={key}><dt><T>{key}</T></dt><dd>{money(value/100)}</dd></div>)}
        </dl>
        <small><T>Completed bookings only. Cash counts after receipt is confirmed.</T></small>
      </section>
    </div>
    <section className="income-panel" id="income-transfers" tabIndex={-1}>
      <h2><Wallet size={19}/><T>Withdrawals and refunds</T></h2>
      <small><T>Cash payments go directly to you.</T></small>
      {!transfers.length && <p className="income-empty"><T>No withdrawals or refunds to manage.</T></p>}
      {transfers.map(job =>
        <article key={job._id}>
          <strong>{job.jobTitle} · {money(amountOf(job))} · #{job._id.slice(-8)}</strong>
          <FinanceActions job={job} role="provider" refresh={() => setRevision(value => value + 1)} />
        </article>)}
    </section>
    <Transactions jobs={jobs}/>
  </div>;
}

function PaymentChart({ months }) {
  const [selected, select] = useState(null);
  const [period, setPeriod] = useState(6);
  const bars = Object.entries(months).slice(0,period).reverse();
  const max = Math.max(1,...bars.map(([,amount])=>amount));
  const [month,total] = bars.find(([name])=>name===selected) || bars.at(-1);
  return <section className="income-panel income-chart">
    <div className="income-heading">
      <h2><ChartColumn size={19}/><T>Monthly payments</T></h2>
      <div className="income-tabs">
        {[3,6].map(n=><button key={n} aria-pressed={period===n} onClick={()=>{
          setPeriod(n);
          select(null);
        }}><T>{n===3 ? "3 months" : "6 months"}</T></button>)}
      </div>
    </div>
    <div className="income-readout" aria-live="polite"><strong>{money(total/100)}</strong>{month}</div>
    <div className="income-bars">
      {bars.map(([name,value])=>
        <button key={name} aria-pressed={month===name} onClick={()=>select(name)}
          aria-label={name+" · "+money(value/100)} title={name+" · "+money(value/100)}>
          <span><i style={{height:(100*value/max)+"%"}}/></span>
          {name.split(" ")[0]}
        </button>)}
    </div>
    <small><T>Select a month to see payments before refunds.</T></small>
  </section>;
}

function Transactions({ jobs }) {
  const [query,setQuery] = useState("");
  const [filter,setFilter] = useState("All");
  const term = query.trim().toLowerCase();
  const items = jobs.filter(job=>{
    const paid = job.paymentStatus==="paid";
    const refunded = job.refund?.status==="refunded";
    if (filter==="Paid" && (!paid || refunded)) return false;
    if (filter==="Awaiting payment" && paid) return false;
    if (filter==="Refunded" && !refunded) return false;
    return [job.jobTitle,job.request?.title,job.customer?.name,job._id].some(value=>value?.toLowerCase().includes(term));
  });
  return <section className="income-panel">
    <div className="income-heading">
      <h2><T>Transaction history</T> <small>({items.length})</small></h2>
      <label className="income-search"><Search size={16}/><T>Search</T>
        <input type="search" value={query} onChange={e=>setQuery(e.target.value)}/>
      </label>
    </div>
    <div className="income-tabs">
      {["All","Paid","Awaiting payment","Refunded"].map(key=>
        <button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}><T>{key}</T></button>)}
    </div>
    {!items.length && <p role="status" className="income-empty"><T>{jobs.length ? "No matching transactions." : "No completed jobs yet."}</T></p>}
    {items.map(job => {
      const status = job.refund?.status==="refunded" ? "refunded" : job.paymentStatus;
      return <Link className="income-row" key={job._id} to={"/provider/bookings/" + job._id}>
        <span><b>{job.jobTitle || job.request?.title}</b> · {job.customer?.name}
          <small>{new Date(dateOf(job)).toLocaleDateString("en-GB", { timeZone:"Asia/Dhaka" })} · <T>{job.paymentMethod}</T></small>
        </span>
        <span className="income-status" data-state={status}><T>{status==="refunded"?"Refunded":status}</T></span>
        <strong>{money(amountOf(job))} <ArrowUpRight size={16}/></strong>
      </Link>;
    })}
  </section>;
}

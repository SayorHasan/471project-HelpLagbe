import { adminPage } from "../../utils/adminAccess";
import { Attention, SearchBox } from "./Desk";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Users, ShieldCheck, Clock3, RefreshCw, ClipboardList, CheckCircle2, ArrowUpRight } from "lucide-react";
import { T } from "../../Language";
import { useAuth } from "../../context/useAuth";
import { getAdminDashboardSummary } from "../../services/adminService";
import Operations from "./Operations";
import "./dashboard.css";

const metrics = [
  ["totalUsers", "Total Users", Users, "users"],
  ["verifiedProviders", "Verified Pros", ShieldCheck, "users"],
  ["pendingVerifications", "Pending Verifications", Clock3, "providers"],
  ["activeRequests", "Active Requests", ClipboardList],
  ["completedBookings", "Completed Bookings", CheckCircle2, "bookings"],
];

export default function AdminDashboard() {
  const { user } = useAuth();
  const [summary,setSummary] = useState(null);
  const [revision,refresh] = useState(0);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  useEffect(() => {
    let active = true;
    getAdminDashboardSummary()
      .then(response => { if (active) setSummary(response.summary); })
      .catch(e => { if (active) setError(e.response?.data?.message || "Unable to load platform metrics."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  return <div className="market-admin">
    <header className="ma-heading">
      <div>
        <p className="ma-kicker">HelpLagbe · Dhaka</p>
        <h1><T>Marketplace overview</T></h1>
        <p><T>Hello,</T> {user.name.split(" ")[0]}. Here’s what’s happening across the marketplace.</p>
      </div>
      <button type="button" disabled={loading} onClick={() => {
        setLoading(true);
        setError("");
        refresh(v => v + 1);
      }}><RefreshCw size={15} /><T>{loading ? "Refreshing…" : "Refresh"}</T></button>
    </header>
    {error && <p role="alert">{error}</p>}
    {adminPage(user,"/admin/live") && <Link className="ma-card ma-title" to="/admin/live">
      <T>Live Operations</T> <span>Jobs · Requests · Provider presence <ArrowUpRight size={16}/></span>
    </Link>}
    <SearchBox />
    <section className="ma-metrics" aria-label="Platform totals" aria-busy={loading}>
      {metrics.map(([key,label,Icon,path]) => {
        const body = <>
          <span className="ma-icon"><Icon size={19} /></span>
          <strong>{summary?.[key]?.toLocaleString("en-BD") ?? (loading ? "…" : "—")}</strong>
          <span><T>{label}</T></span>
          {path && <ArrowUpRight size={15} className="ma-arrow" />}
        </>;
        return path && adminPage(user,"/admin/"+path) ? <Link key={key} to={"/admin/"+path}>{body}</Link> : <div key={key}>{body}</div>;
      })}
    </section>
    <Attention key={revision} />
    <Operations refreshVersion={revision} pending={summary?.pendingVerifications} />
  </div>;
}

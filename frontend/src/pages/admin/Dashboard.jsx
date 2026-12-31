import { adminPage, adminWorkspace } from "../../utils/adminAccess";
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
  const { user, workspaceVersion } = useAuth();
  const workspace = adminWorkspace(user);
  const [summary,setSummary] = useState(null);
  const [revision,refresh] = useState(0);
  const refreshKey = revision + ":" + workspaceVersion;
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  useEffect(() => {
    let active = true;
    getAdminDashboardSummary()
      .then(response => { if (active) { setSummary(response.summary); setError(""); } })
      .catch(e => { if (active) setError(e.response?.data?.message || "Unable to load platform metrics."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshKey]);

  return <div className="market-admin">
    <header className="ma-heading">
      <div>
        <p className="ma-kicker"><T>{workspace.label}</T> · Dhaka</p>
        <h1><T>{workspace.title}</T></h1>
        <p><T>{workspace.description}</T></p>
      </div>
      <aside className="ma-actions">
        {workspace.action && <Link to={workspace.to}><T>{workspace.action}</T><ArrowUpRight size={16}/></Link>}
        <button type="button" disabled={loading} onClick={() => {
          setLoading(true);
          setError("");
          refresh(v => v + 1);
        }}><RefreshCw size={15} /><T>{loading ? "Refreshing…" : "Refresh"}</T></button>
      </aside>
    </header>
    {error && <p role="alert">{error}</p>}
    <SearchBox />
    <Attention key={revision} />
    <section className="ma-metrics" aria-label="Platform totals" aria-busy={loading}>
      {metrics.map(([key,label,Icon,path]) => {
        const linked = path && adminPage(user,"/admin/"+path);
        const body = <>
          <span className="ma-icon"><Icon size={19} /></span>
          <strong>{summary?.[key]?.toLocaleString("en-BD") ?? (loading ? "…" : "—")}</strong>
          <span><T>{label}</T></span>
          {linked && <ArrowUpRight size={15} className="ma-arrow" />}
        </>;
        return linked ? <Link key={key} to={"/admin/"+path}>{body}</Link> : <div key={key}>{body}</div>;
      })}
    </section>
    <Operations refreshVersion={refreshKey} pending={summary?.pendingVerifications} />
  </div>;
}

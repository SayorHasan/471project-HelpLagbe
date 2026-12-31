import { adminPage, adminWorkspace } from "../../utils/adminAccess";
import { Attention, SearchBox } from "./Desk";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Users, ShieldCheck, Clock3, RefreshCw, ClipboardList, CheckCircle2, ArrowUpRight } from "lucide-react";
import { T } from "../../Language";
import { useAuth } from "../../context/useAuth";
import { getAdminDashboardSummary } from "../../services/adminService";
<<<<<<< HEAD
import Operations from "./Operations";
=======
import { serviceRequestCategories } from "../../services/serviceCatalog";
import { subscribeToWorkspaceState } from "../../utils/workspaceState";
>>>>>>> 777ea14 (admin fix)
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
<<<<<<< HEAD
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
=======
    let version = 0;

    const loadSummary = async () => {
      const current = ++version;
      try {
        const data = await getAdminDashboardSummary();
        if (active && current === version) {
          setSummary(data.summary);
          setError("");
        }
      } catch (loadError) {
        if (active && current === version) {
          setError(
            loadError.response?.data?.message ||
              "Unable to load platform metrics."
          );
        }
      } finally {
        if (active && current === version) setLoading(false);
      }
    };

    loadSummary();
    const unsubscribe = subscribeToWorkspaceState(loadSummary);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const stats = [
    {
      label: "Total Users",
      value: summary?.totalUsers,
      icon: Users,
      description: "Registered platform users",
      to: "/admin/users",
    },
    {
      label: "Verified Pros",
      value: summary?.verifiedProviders,
      icon: ShieldCheck,
      description: "Approved provider accounts",
      to: "/admin/users?role=provider&verification=approved",
    },
    {
      label: "Pending Verification",
      value: summary?.pendingVerifications,
      icon: Clock3,
      description: "Awaiting admin review",
      to: "/admin/providers",
    },
    {
      label: "Active Requests",
      value: summary?.activeRequests,
      icon: ClipboardList,
      description: "Open customer requests",
      to: "/admin/bookings",
    },
    {
      label: "Completed Bookings",
      value: summary?.completedBookings,
      icon: CheckCircle2,
      description: "Completed service jobs",
      to: "/admin/bookings?status=completed",
    },
    {
      label: "Open Complaints",
      value: summary?.openComplaints,
      icon: MessageSquareWarning,
      description: "Unresolved support tickets",
      to: "/admin/complaints",
    },
  ];

  return (
    <div className="admin-dashboard">
      <section className="admin-welcome">
        <div>
          <span className="dashboard-eyebrow">ADMIN WORKSPACE</span>
          <h1>Hello, {user.name.split(" ")[0]}</h1>
          <p>Monitor and manage the HelpLagbe platform.</p>
        </div>

        <div className="admin-status">
          <Activity size={17} />
          Platform Administration
        </div>
      </section>

      <section className="admin-stats">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <Link className="admin-stat-card" to={stat.to} key={stat.label}>
              <div className="admin-stat-icon"><Icon size={21} aria-hidden="true" /></div>
              <span className="admin-stat-heading">{stat.label}</span>
              <h2>{loading ? "..." : stat.value ?? "—"}</h2>
              <p>{stat.description}</p>
              <ArrowRight className="admin-stat-arrow" size={18} aria-hidden="true" />
            </Link>
          );
        })}
      </section>

      {error && <p className="admin-dashboard-error" role="alert">{error}</p>}

      <section className="admin-verification">
        <div className="admin-section-heading">
          <div>
            <h2>Provider Verification</h2>
            <p>Review new provider applications.</p>
          </div>

          <Link to="/admin/providers" className="admin-text-link">
            View applications <ArrowRight size={16} />
          </Link>
        </div>

        <div className="admin-empty-state">
          <div className="admin-empty-icon">
            <ShieldCheck size={30} />
          </div>

          <h3>Verification management</h3>
          <p>
            Review submitted provider documents and approve or reject
            applications from the verification queue.
          </p>

          <Link to="/admin/providers" className="admin-action-button">
            Manage providers
          </Link>
        </div>
      </section>

      <section className="admin-management">
        <h2>Platform Management</h2>
        <p>Quick access to administrative tools.</p>

        <div className="admin-management-grid">
          <Link to="/admin/providers" className="admin-management-card">
            <ShieldCheck size={23} />
            <h3>Provider Verification</h3>
            <p>Review and manage provider applications.</p>
            <ArrowRight size={17} />
          </Link>

          <Link to="/admin/complaints" className="admin-management-card">
            <MessageSquareWarning size={23} />
            <h3>Complaint Management</h3>
            <p>Review reports and record resolution updates.</p>
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      <section className="admin-category-manager">
        <div className="admin-section-heading">
          <div>
            <h2>Category Manager</h2>
            <p>Current service categories available across HelpLagbe.</p>
          </div>
          <span className="admin-catalog-badge">
            <Layers3 size={15} /> Read-only catalog
          </span>
        </div>

        <p className="admin-catalog-note">
          Category changes are managed in the shared service configuration.
        </p>

        <div className="admin-category-table-wrap">
          <table className="admin-category-table">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">Catalog status</th>
              </tr>
            </thead>
            <tbody>
              {serviceRequestCategories.map((category) => (
                <tr key={category}>
                  <td>{category}</td>
                  <td>
                    <span className="admin-category-status">Available</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
>>>>>>> 777ea14 (admin fix)
}

import Operations from "./Operations";
import { useCatalogue } from "../../services/catalogue";
import { Outcomes } from "../Matches";
import { T } from "../../Language";

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  ShieldCheck,
  Clock3,
  ArrowRight,
  MessageSquareWarning,
  Activity,
  ClipboardList,
  CheckCircle2,
  Layers3,
} from "lucide-react";

import { useAuth } from "../../context/useAuth";
import { getAdminDashboardSummary } from "../../services/adminService";
import { serviceRequestCategories } from "../../services/serviceCatalog";
import "./dashboard.css";

function AdminDashboard() {
  useCatalogue();
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    getAdminDashboardSummary()
      .then((data) => {
        if (active) setSummary(data.summary);
      })
      .catch((loadError) => {
        if (active) {
          setError(
            loadError.response?.data?.message ||
              "Unable to load platform metrics."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const stats = [
    {
      label: "Total Users",
      value: summary?.totalUsers,
      icon: Users,
      description: "Registered platform users",
    },
    {
      label: "Verified Pros",
      value: summary?.verifiedProviders,
      icon: ShieldCheck,
      description: "Approved provider accounts",
    },
    {
      label: "Pending Verifications",
      value: summary?.pendingVerifications,
      icon: Clock3,
      description: "Awaiting admin review",
    },
    {
      label: "Active Requests",
      value: summary?.activeRequests,
      icon: ClipboardList,
      description: "Open customer requests",
    },
    {
      label: "Completed Bookings",
      value: summary?.completedBookings,
      icon: CheckCircle2,
      description: "Completed service jobs",
    },
  ];

  return (
    <div className="admin-dashboard">
      <section className="admin-welcome">
        <div>
          <span className="dashboard-eyebrow">ADMIN WORKSPACE</span>
          <h1><T>Hello,</T> {user.name.split(" ")[0]}</h1>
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
            <div className="admin-stat-card" key={stat.label}>
              <div className="admin-stat-heading">
                <div className="admin-stat-icon">
                  <Icon size={21} />
                </div>
                <span>{stat.label}</span>
              </div>

              <h2>{loading ? "..." : stat.value ?? "—"}</h2>
              <p>{stat.description}</p>
            </div>
          );
        })}
      </section>

      {error && <p className="admin-dashboard-error" role="alert">{error}</p>}

      <Operations />
      <Outcomes />
      <section className="admin-verification">
        <div className="admin-section-heading">
          <div>
            <h2><T>Provider Verification</T></h2>
            <p>Review new provider applications.</p>
          </div>

          <Link to="/admin/providers" className="admin-text-link">
            <T>View applications</T> <ArrowRight size={16} />
          </Link>
        </div>

        <div className="admin-empty-state">
          <div className="admin-empty-icon">
            <ShieldCheck size={30} />
          </div>

          <h3><T>Verification management</T></h3>
          <p>
            Review submitted provider documents and approve or reject
            applications from the verification queue.
          </p>

          <Link to="/admin/providers" className="admin-action-button">
            <T>Manage providers</T>
          </Link>
        </div>
      </section>

      <section className="admin-management">
        <h2><T>Platform Management</T></h2>
        <p>Quick access to administrative tools.</p>

        <div className="admin-management-grid">
          <Link to="/admin/providers" className="admin-management-card">
            <ShieldCheck size={23} />
            <h3><T>Provider Verification</T></h3>
            <p>Review and manage provider applications.</p>
            <ArrowRight size={17} />
          </Link>

          <Link to="/admin/complaints" className="admin-management-card">
            <MessageSquareWarning size={23} />
            <h3><T>Complaint Management</T></h3>
            <p>Review reports and record resolution updates.</p>
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      <section className="admin-category-manager">
        <div className="admin-section-heading">
          <div>
            <h2><T>Category Manager</T></h2>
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
                <th scope="col"><T>Category</T></th>
                <th scope="col"><T>Catalog status</T></th>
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
}

export default AdminDashboard;


import { Link } from "react-router-dom";
import {
  Users,
  UserRound,
  ShieldCheck,
  Clock3,
  ArrowRight,
  ClipboardList,
  Settings,
  Activity,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";

function AdminDashboard() {
  const { user } = useAuth();

  const stats = [
    {
      label: "Total Users",
      value: "—",
      icon: Users,
      description: "Registered platform users",
    },
    {
      label: "Customers",
      value: "—",
      icon: UserRound,
      description: "Customer accounts",
    },
    {
      label: "Service Providers",
      value: "—",
      icon: ShieldCheck,
      description: "Provider accounts",
    },
    {
      label: "Pending Verification",
      value: "—",
      icon: Clock3,
      description: "Awaiting admin review",
    },
  ];

  return (
    <div className="admin-dashboard">
      <section className="admin-welcome">
        <div>
          <span className="dashboard-eyebrow">ADMIN WORKSPACE</span>
          <h1>Hello, {user.name.split(" ")[0]} 👋</h1>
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

              <h2>{stat.value}</h2>
              <p>{stat.description}</p>
            </div>
          );
        })}
      </section>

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
            Provider applications will appear here when the verification
            API is connected.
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
          <Link to="/admin/users" className="admin-management-card">
            <Users size={23} />
            <h3>User Management</h3>
            <p>Manage customer and provider accounts.</p>
            <ArrowRight size={17} />
          </Link>

          <Link to="/admin/categories" className="admin-management-card">
            <ClipboardList size={23} />
            <h3>Service Categories</h3>
            <p>Manage available service categories.</p>
            <ArrowRight size={17} />
          </Link>

          <Link to="/admin/settings" className="admin-management-card">
            <Settings size={23} />
            <h3>Platform Settings</h3>
            <p>Configure platform administration.</p>
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>
    </div>
  );
}

export default AdminDashboard;

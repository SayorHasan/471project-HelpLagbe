
import { Link } from "react-router-dom";
import {
  ClipboardList,
  Send,
  CalendarDays,
  Star,
  ArrowRight,
  Clock3,
  ShieldCheck,
  BriefcaseBusiness,
  HandCoins,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";

function ProviderDashboard() {
  const { user } = useAuth();

  const stats = [
    {
      label: "Available Requests",
      value: "0",
      icon: ClipboardList,
      description: "Requests matching your services",
    },
    {
      label: "Submitted Quotes",
      value: "0",
      icon: Send,
      description: "Your submitted quotations",
    },
    {
      label: "Upcoming Jobs",
      value: "0",
      icon: CalendarDays,
      description: "Scheduled service bookings",
    },
    {
      label: "Average Rating",
      value: "—",
      icon: Star,
      description: "Customer feedback",
    },
  ];

  const isApproved = user.providerVerification === "approved";

  return (
    <div className="provider-dashboard">
      <section className="provider-welcome">
        <div>
          <span className="dashboard-eyebrow">PROVIDER WORKSPACE</span>
          <h1>Hello, {user.name.split(" ")[0]} 👋</h1>
          <p>Manage your services, quotations, and work schedule.</p>
        </div>

        <Link to="/provider/profile" className="provider-profile-button">
          View Profile <ArrowRight size={16} />
        </Link>
      </section>

      <section
        className={`verification-card ${isApproved ? "approved" : "pending"}`}
      >
        <div className="verification-icon">
          <ShieldCheck size={25} />
        </div>

        <div className="verification-content">
          <h3>
            {isApproved
              ? "Your provider account is verified"
              : "Your account is awaiting verification"}
          </h3>

          <p>
            {isApproved
              ? "You can now access eligible service opportunities and submit quotations."
              : "Our admin team needs to review your provider account before you can offer services."}
          </p>
        </div>

        <span className="verification-status">
          {user.providerVerification}
        </span>
      </section>

      <section className="provider-stats">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div className="provider-stat-card" key={stat.label}>
              <div className="provider-stat-heading">
                <div className="provider-stat-icon">
                  <Icon size={20} />
                </div>
                <span>{stat.label}</span>
              </div>

              <h2>{stat.value}</h2>
              <p>{stat.description}</p>
            </div>
          );
        })}
      </section>

      <section className="provider-quick-actions">
        <div>
          <h2>Manage your work</h2>
          <p>Access your most important provider tools.</p>
        </div>

        <div className="provider-action-grid">
          <Link
            to="/provider/requests"
            className="provider-action-card"
          >
            <div className="provider-action-icon">
              <BriefcaseBusiness size={23} />
            </div>
            <h3>Find Requests</h3>
            <p>Discover service opportunities.</p>
            <ArrowRight size={17} />
          </Link>

          <Link
            to="/provider/schedule"
            className="provider-action-card"
          >
            <div className="provider-action-icon">
              <CalendarDays size={23} />
            </div>
            <h3>My Schedule</h3>
            <p>Manage your availability.</p>
            <ArrowRight size={17} />
          </Link>

          <Link
            to="/provider/bookings"
            className="provider-action-card"
          >
            <div className="provider-action-icon">
              <BriefcaseBusiness size={23} />
            </div>
            <h3>My Bookings</h3>
            <p>Review upcoming, active, and past jobs.</p>
            <ArrowRight size={17} />
          </Link>

          <Link
            to="/provider/quotations"
            className="provider-action-card"
          >
            <div className="provider-action-icon">
              <HandCoins size={23} />
            </div>
            <h3>My Quotations</h3>
            <p>Track offers and customer responses.</p>
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      <section className="provider-activity">
        <div className="provider-section-heading">
          <div>
            <h2>Recent Activity</h2>
            <p>Keep track of your latest provider activities.</p>
          </div>
        </div>

        <div className="provider-empty-state">
          <Clock3 size={32} />
          <h3>No recent activity</h3>
          <p>
            Your quotations and booking activities will appear here.
          </p>
        </div>
      </section>
    </div>
  );
}

export default ProviderDashboard;

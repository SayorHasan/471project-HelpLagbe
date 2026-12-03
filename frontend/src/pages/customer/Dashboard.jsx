
import { Link } from "react-router-dom";
import {
  ClipboardList,
  Clock3,
  CheckCircle2,
  Search,
  ArrowRight,
  Plus,
  BriefcaseBusiness,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";

function CustomerDashboard() {
  const { user } = useAuth();

  const stats = [
    {
      label: "Total Requests",
      value: "0",
      icon: ClipboardList,
      description: "All your service requests",
    },
    {
      label: "Pending Requests",
      value: "0",
      icon: Clock3,
      description: "Waiting for responses",
    },
    {
      label: "Completed Jobs",
      value: "0",
      icon: CheckCircle2,
      description: "Successfully completed",
    },
  ];

  return (
    <div className="customer-dashboard">
      <section className="customer-welcome">
        <div>
          <span className="dashboard-eyebrow">CUSTOMER WORKSPACE</span>
          <h1>Hello, {user.name.split(" ")[0]} 👋</h1>
          <p>
            Find trusted professionals and get your work done without the
            hassle.
          </p>
        </div>

        <Link to="/" className="customer-primary-button">
          <Plus size={18} />
          Find a Service
        </Link>
      </section>

      <section className="customer-stats">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div className="customer-stat-card" key={stat.label}>
              <div className="customer-stat-top">
                <div className="customer-stat-icon">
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

      <section className="customer-discovery">
        <div className="discovery-content">
          <span>NEED A HAND?</span>
          <h2>Find the right professional for your next task.</h2>
          <p>
            Explore service categories, describe what you need, and compare
            quotations from professionals.
          </p>

          <Link to="/" className="discovery-button">
            Explore Services
            <ArrowRight size={17} />
          </Link>
        </div>

        <div className="discovery-icon">
          <Search size={76} strokeWidth={1.3} />
        </div>
      </section>

      <section className="customer-recent">
        <div className="customer-section-heading">
          <div>
            <h2>Recent Requests</h2>
            <p>Keep track of your latest service requests.</p>
          </div>

          <Link to="/" className="customer-text-link">
            Browse services <ArrowRight size={15} />
          </Link>
        </div>

        <div className="customer-empty-state">
          <div className="empty-state-icon">
            <BriefcaseBusiness size={30} />
          </div>

          <h3>No requests yet</h3>
          <p>
            Your service requests will appear here once you start hiring
            professionals.
          </p>

          <Link to="/" className="empty-state-button">
            Find your first service
          </Link>
        </div>
      </section>
    </div>
  );
}

export default CustomerDashboard;

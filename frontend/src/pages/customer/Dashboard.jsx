
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ClipboardList,
  Clock3,
  CheckCircle2,
  Search,
  ArrowRight,
  Plus,
  BriefcaseBusiness,
  CalendarDays,
  Wrench,
  Snowflake,
  ArrowUpRight,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import { getMyServiceRequests } from "../../services/serviceRequestService";
import { customerServices } from "../../services/serviceCatalog";

function CustomerDashboard() {
  const { user } = useAuth();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchRequests = async () => {
      try {
        setLoading(true);
        setError("");

        const data = await getMyServiceRequests();
        setRequests(data.serviceRequests || []);
      } catch (error) {
        setError(
          error.response?.data?.message ||
            "Unable to load your service requests."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchRequests();
  }, []);

  const stats = [
    {
      label: "Total Requests",
      value: requests.length,
      icon: ClipboardList,
      description: "All your service requests",
    },
    {
      label: "Open Requests",
      value: requests.filter((request) => request.status === "open").length,
      icon: Clock3,
      description: "Waiting for a hiring decision",
    },
    {
      label: "Active Bookings",
      value: requests.filter((request) => request.status === "hired").length,
      icon: BriefcaseBusiness,
      description: "Professionals hired",
    },
    {
      label: "Completed Jobs",
      value: requests.filter((request) => request.status === "completed")
        .length,
      icon: CheckCircle2,
      description: "Successfully completed",
    },
  ];

  const getStatusLabel = (status) => {
    const labels = {
      open: "Open",
      hired: "Professional hired",
      cancelled: "Cancelled",
      completed: "Completed",
    };

    return labels[status] || status;
  };

  const getRequestLink = (request) => {
    if (request.status === "hired" || request.status === "completed") {
      return "/customer/bookings";
    }

    return `/customer/requests/${request._id}/quotations`;
  };

  return (
    <div className="customer-dashboard">
      {/* Welcome */}
      <section className="customer-welcome">
        <div>
          <span className="dashboard-eyebrow">CUSTOMER WORKSPACE</span>
          <h1>Hello, {user?.name?.split(" ")[0] || "there"} 👋</h1>
          <p>
            Find trusted professionals and get your work done without the
            hassle.
          </p>
        </div>

        <Link
          to="/customer/requests/new"
          className="customer-primary-button"
        >
          <Plus size={18} />
          Find a Service
        </Link>
      </section>

      <section className="customer-services" id="available-services">
        <div className="customer-section-heading">
          <div>
            <h2>Available home services</h2>
            <p>Choose a service to tell us what you need help with.</p>
          </div>
        </div>

        <div className="customer-services-grid">
          {customerServices.map((service) => {
            return (
              <Link
                to={`/customer/requests/new?service=${service.id}`}
                className="customer-service-card"
                key={service.id}
              >
                <span className="customer-service-icon" aria-hidden="true">
                  {service.icon}
                </span>
                <span className="customer-service-info">
                  <strong>{service.name}</strong>
                  <span>{service.description}</span>
                  <span className="customer-service-action">
                    Request service <ArrowRight size={15} />
                  </span>
                </span>
                <ArrowUpRight
                  className="customer-service-arrow"
                  size={18}
                />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Statistics */}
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

              <h2>{loading ? "..." : stat.value}</h2>
              <p>{stat.description}</p>
            </div>
          );
        })}
      </section>

      {/* Discovery Banner */}
      <section className="customer-discovery">
        <div className="discovery-content">
          <span>NEED A HAND?</span>
          <h2>Find the right professional for your next task.</h2>
          <p>
            Explore service categories, describe what you need, and compare
            quotations from professionals.
          </p>

          <Link
            to="/customer/requests/new"
            className="discovery-button"
          >
            Explore Services
            <ArrowRight size={17} />
          </Link>
        </div>

        <div className="discovery-icon">
          <Search size={76} strokeWidth={1.3} />
        </div>
      </section>

      {/* Recent Requests */}
      <section className="customer-recent">
        <div className="customer-section-heading">
          <div>
            <h2>Recent Requests</h2>
            <p>Your three latest service requests.</p>
          </div>

          <Link
            to="/customer/requests"
            className="customer-text-link"
          >
            View All Requests <ArrowRight size={15} />
          </Link>
        </div>

        {loading ? (
          <div className="customer-empty-state">
            <p>Loading your service requests...</p>
          </div>
        ) : error ? (
          <div className="customer-empty-state">
            <h3>Something went wrong</h3>
            <p>{error}</p>
          </div>
        ) : requests.length === 0 ? (
          <div className="customer-empty-state">
            <div className="empty-state-icon">
              <BriefcaseBusiness size={30} />
            </div>

            <h3>No requests yet</h3>
            <p>
              Your service requests will appear here once you create your
              first request.
            </p>

            <Link
              to="/customer/requests/new"
              className="empty-state-button"
            >
              Find your first service
            </Link>
          </div>
        ) : (
          <div className="customer-request-list">
            {requests.slice(0, 3).map((request) => {
              const isAC = request.title.toLowerCase().includes("ac");
              const RequestIcon = isAC ? Snowflake : Wrench;

              const formattedDate = new Date(
                request.preferredStart
              ).toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                timeZone: "Asia/Dhaka",
              });

              return (
                <Link
                  to={getRequestLink(request)}
                  className="customer-request-card"
                  key={request._id}
                >
                  <div
                    className={`request-service-icon ${
                      isAC ? "ac-icon" : ""
                    }`}
                  >
                    <RequestIcon size={23} strokeWidth={1.8} />
                  </div>

                  <div className="request-main-info">
                    <div className="request-title-row">
                      <h3>{request.title}</h3>

                      <span
                        className={`request-status status-${request.status}`}
                      >
                        {getStatusLabel(request.status)}
                      </span>
                    </div>

                    <div className="request-details">
                      <span>{request.category}</span>

                      <span className="request-detail-separator">•</span>

                      <span className="request-date">
                        <CalendarDays size={14} />
                        {formattedDate}
                      </span>
                    </div>
                  </div>

                  <div className="request-card-arrow">
                    <ArrowUpRight size={19} />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default CustomerDashboard;

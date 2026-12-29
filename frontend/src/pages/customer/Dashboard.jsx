import { T } from "../../Language";

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ClipboardList,
  Clock3,
  ArrowRight,
  Plus,
  BriefcaseBusiness,
  CalendarDays,
  Wrench,
  Snowflake,
  ArrowUpRight,
  XCircle,
  Search,
} from "lucide-react";

import { useAuth } from "../../context/useAuth";
import "./dashboard.css";
import { getMyServiceRequests } from "../../services/serviceRequestService";
import { customerServices } from "../../services/serviceCatalog";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";

function CustomerDashboard() {
  const { user, workspaceVersion } = useAuth();
  const socket = useRealtimeSocket();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const fetchRequests = async () => {
      try {
        const data = await getMyServiceRequests();
        if (active) {
          setRequests((data.serviceRequests || []).map(request =>
            request.booking?._id ? { ...request, status: "hired" } : request
          ));
          setError("");
        }
      } catch (error) {
        if (active) {
          setError(
            error.response?.data?.message ||
              "Unable to load your service requests."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchRequests();
    if (socket) {
      socket.on("connect", fetchRequests);
      socket.on("request:updated", fetchRequests);
      socket.on("booking:updated", fetchRequests);
      socket.on("booking:created", fetchRequests);
    }

    return () => {
      active = false;
      if (socket) {
        socket.off("connect", fetchRequests);
        socket.off("request:updated", fetchRequests);
        socket.off("booking:updated", fetchRequests);
        socket.off("booking:created", fetchRequests);
      }
    };
  }, [socket, workspaceVersion]);

  const stats = [
    {
      to: "/customer/requests",
      label: "Total Requests",
      value: requests.length,
      icon: ClipboardList,
      description: "All your service requests",
    },
    {
      to: "/customer/requests?status=active",
      label: "Active Requests",
      value: requests.filter((request) => request.status === "active").length,
      icon: Clock3,
      description: "Waiting for a hiring decision",
    },
    {
      to: "/customer/requests?status=hired",
      label: "Hired Requests",
      value: requests.filter((request) => request.status === "hired").length,
      icon: BriefcaseBusiness,
      description: "Professionals hired",
    },
    {
      to: "/customer/requests?status=cancelled",
      label: "Cancelled Requests",
      value: requests.filter(
        (request) => request.status === "cancelled"
      ).length,
      icon: XCircle,
      description: "Cancelled before hiring a professional",
    },
  ];

  const getStatusLabel = (status) => {
    const labels = {
      active: "Active",
      hired: "Professional hired",
      cancelled: "Cancelled",
    };

    return labels[status] || status;
  };

  const getRequestLink = (request) => {
    if (request.status === "hired") {
      return "/customer/bookings";
    }

    if (request.status === "cancelled") {
      return "/customer/requests";
    }

    return `/customer/requests/${request._id}/quotations`;
  };

  return (
    <div className="customer-dashboard">
      {/* Welcome */}
      <section className="customer-welcome">
        <div>
          <span className="dashboard-eyebrow">CUSTOMER WORKSPACE</span>
          <h1><T>Hello,</T> {user?.name?.split(" ")[0] || "there"}</h1>
          <p>
            Find trusted professionals and get your work done without the
            hassle.
          </p>
        </div>

        <div className="customer-welcome-actions">
          <Link to="/professionals" className="profile-secondary-button">
            <Search size={18} />
            <T>Find a professional</T>
          </Link>
          <Link
            to="/customer/requests/new"
            className="customer-primary-button"
          >
            <Plus size={18} />
            <T>Find a Service</T>
          </Link>
        </div>
      </section>

      <section className="customer-services" id="available-services">
        <div className="customer-section-heading">
          <div>
            <h2><T>Available home services</T></h2>
            <p>Choose a service to tell us what you need help with.</p>
          </div>
        </div>

        <div className="customer-services-grid">
          {customerServices.map((service) => {
            const ServiceIcon = service.icon;

            return (
              <Link
                to={`/customer/requests/new?service=${service.id}`}
                className="customer-service-card"
                key={service.id}
              >
                <span className="customer-service-icon" aria-hidden="true">
                  <ServiceIcon size={23} strokeWidth={1.8} />
                </span>
                <span className="customer-service-info">
                  <strong>{service.name}</strong>
                  <span>{service.description}</span>
                  <span className="customer-service-action">
                    <T>Request service</T> <ArrowRight size={15} />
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
            <Link to={stat.to} className="customer-stat-card overview-link" key={stat.label}>
              <div className="customer-stat-top">
                <div className="customer-stat-icon">
                  <Icon size={21} />
                </div>
                <span><T>{stat.label}</T></span>
              </div>

              <h2>{loading ? "…" : error ? "—" : stat.value}</h2>
              <p><T>{stat.description}</T></p>
            </Link>
          );
        })}
      </section>

      {/* Recent Requests */}
      <section className="customer-recent">
        <div className="customer-section-heading">
          <div>
            <h2><T>Recent Requests</T></h2>
            <p>Your three latest service requests.</p>
          </div>

          <Link
            to="/customer/requests"
            className="customer-text-link"
          >
            <T>View All Requests</T> <ArrowRight size={15} />
          </Link>
        </div>

        {loading ? (
          <div className="customer-empty-state">
            <p>Loading your service requests...</p>
          </div>
        ) : error ? (
          <div className="customer-empty-state">
            <h3><T>Something went wrong</T></h3>
            <p>{error}</p>
          </div>
        ) : requests.length === 0 ? (
          <div className="customer-empty-state">
            <div className="empty-state-icon">
              <BriefcaseBusiness size={30} />
            </div>

            <h3><T>No requests yet</T></h3>
            <p>
              Your service requests will appear here once you create your
              first request.
            </p>

            <Link
              to="/customer/requests/new"
              className="empty-state-button"
            >
              <T>Find your first service</T>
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

import { ProviderTools } from "./ProviderTools";
import "../../components/customer/CustomerTools.css";
import { T } from "../../Language";

import { useEffect, useState } from "react";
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
  MapPin,
} from "lucide-react";

import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import { useAuth } from "../../context/useAuth";
import { getProviderBookings } from "../../services/bookingService";
import { getMyReviews } from "../../services/reviewService";
import { getMarketplaceRequests } from "../../services/marketplaceService";
import { getProviderQuotations } from "../../services/quotationService";
import { getAvailabilityStatus } from "../../services/availabilityService";
import "./dashboard.css";

function ProviderDashboard() {
  const { user, workspaceVersion } = useAuth();
  const socket = useRealtimeSocket();
  const [opportunityVersion, setOpportunityVersion] = useState(0);
  useEffect(() => {
    const refresh = () => setOpportunityVersion((version) => version + 1);
    socket?.on("connect", refresh);
    return () => {
      socket?.off("connect", refresh);
    };
  }, [socket]);
  const isApproved = user.providerVerification === "approved";
  const [dashboardData, setDashboardData] = useState({
    requests: null,
    quotations: null,
    bookings: null,
    averageRating: null,
    reviewCount: null,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [scheduleSaved, setScheduleSaved] = useState(true);

  useEffect(() => {
    if (!isApproved) return undefined;
    let active = true;
    getAvailabilityStatus()
      .then((data) => {
        if (active) setScheduleSaved(data.isConfigured !== false);
      })
      .catch(() => {}); // The reminder is optional; stay quiet if it cannot load.
    return () => {
      active = false;
    };
  }, [isApproved, workspaceVersion, opportunityVersion]);

  useEffect(() => {
    let active = true;
    const requestSource = isApproved
      ? getMarketplaceRequests()
      : Promise.resolve({ serviceRequests: [] });

    Promise.allSettled([
      requestSource,
      isApproved ? getProviderQuotations() : Promise.resolve({ quotations: [] }),
      isApproved ? getProviderBookings() : Promise.resolve({ bookings: [] }),
      getMyReviews(),
    ])
      .then(([requestsResult, quotationsResult, bookingsResult, reviewsResult]) => {
        if (!active) return;

        const failures = [
          requestsResult.status === "rejected" && "matching requests",
          quotationsResult.status === "rejected" && "quotations",
          bookingsResult.status === "rejected" && "bookings",
          reviewsResult.status === "rejected" && "ratings",
        ].filter(Boolean);

        setDashboardData({
          requests:
            requestsResult.status === "fulfilled"
              ? requestsResult.value.serviceRequests || []
              : null,
          quotations:
            quotationsResult.status === "fulfilled"
              ? quotationsResult.value.quotations || []
              : null,
          bookings:
            bookingsResult.status === "fulfilled"
              ? bookingsResult.value.bookings || []
              : null,
          averageRating:
            reviewsResult.status === "fulfilled"
              ? Number(reviewsResult.value.averageRating) || 0
              : null,
          reviewCount:
            reviewsResult.status === "fulfilled"
              ? Number(reviewsResult.value.reviewCount) || 0
              : null,
        });
        setLoadError(
          failures.length
            ? `Could not load ${failures.join(", ")}. Try again later.`
            : ""
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isApproved, workspaceVersion, opportunityVersion]);

  const openRequests = (dashboardData.requests || []).filter(
    (request) => !request.alreadyQuoted
  );
  const upcomingBookings = (dashboardData.bookings || []).filter(
    (booking) => booking.status === "confirmed"
  );
  const completedValue = (dashboardData.bookings || [])
    .filter((booking) => booking.status === "completed")
    .reduce((total, booking) => total + Number(booking.agreedPrice || 0), 0);

  const stats = [
    {
      to: "/provider/requests",
      label: "Available Requests",
      value:
        dashboardData.requests === null ? "—" : openRequests.length,
      icon: ClipboardList,
      description: "Requests matching your services",
    },
    {
      to: "/provider/quotations",
      label: "Submitted Quotes",
      value:
        dashboardData.quotations === null
          ? "—"
          : dashboardData.quotations.length,
      icon: Send,
      description: "Your submitted quotations",
    },
    {
      to: "/provider/bookings",
      label: "Upcoming Jobs",
      value:
        dashboardData.bookings === null ? "—" : upcomingBookings.length,
      icon: CalendarDays,
      description: "Scheduled service bookings",
    },
    {
      to: "/provider/history",
      label: "Completed Job Value",
      value:
        dashboardData.bookings === null
          ? "—"
          : `৳${completedValue.toLocaleString("en-BD")}`,
      icon: HandCoins,
      description: "Agreed value of completed bookings",
    },
    {
      to: "/provider/reviews",
      label: "Average Rating",
      value:
        dashboardData.reviewCount === null
          ? "—"
          : dashboardData.reviewCount
            ? dashboardData.averageRating.toFixed(1)
            : "New",
      icon: Star,
      description:
        dashboardData.reviewCount === null
          ? "Rating unavailable"
          : dashboardData.reviewCount
        ? `${dashboardData.reviewCount} customer ${
            dashboardData.reviewCount === 1 ? "review" : "reviews"
          }`
        : "No customer reviews yet",
    },
  ];

  return (
    <div className="provider-dashboard">
      <section className="provider-welcome">
        <div>
          <span className="dashboard-eyebrow">PROVIDER WORKSPACE</span>
          <h1><T>Hello,</T> {user.name.split(" ")[0]}</h1>
          <p>Manage your services, quotations, and work schedule.</p>
        </div>

        <Link to="/provider/profile" className="provider-profile-button">
          <T>View Profile</T> <ArrowRight size={16} />
        </Link>
      </section>

      <ProviderTools />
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
              : user.providerVerification === "rejected"
                ? "Your provider application was not approved"
                : "Your account is awaiting verification"}
          </h3>

          <p>
            {isApproved
              ? "You can now access eligible service opportunities and submit quotations."
              : user.providerVerification === "rejected"
                ? "Check your notifications for the reason."
                : "Our admin team needs to review your provider account before you can offer services."}
          </p>
        </div>

        <span className="verification-status">
          {user.providerVerification}
        </span>
      </section>

      {isApproved && !scheduleSaved && (
        <section className="verification-card pending">
          <div className="verification-content">
            <h3>Set your working hours so customers can hire you</h3>
            <p>
              Choose the days and hours you work, then press Save Schedule.
              Customers cannot hire you outside these hours.
            </p>
          </div>
          <Link to="/provider/schedule" className="provider-profile-button">
            <T>Set up schedule</T> <ArrowRight size={16} />
          </Link>
        </section>
      )}

      <section className="provider-stats">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <Link to={!isApproved && stat.to === "/provider/requests" ? "/provider/profile" : stat.to} className="provider-stat-card overview-link" key={stat.label}>
              <div className="provider-stat-heading">
                <div className="provider-stat-icon">
                  <Icon size={20} />
                </div>
                <span><T>{stat.label}</T></span>
              </div>

              <h2>{loading ? "..." : stat.value}</h2>
              <p><T>{stat.description}</T></p>
            </Link>
          );
        })}
      </section>

      {loadError && (
        <p className="provider-dashboard-error" role="alert">
          {loadError}
        </p>
      )}

      <section className="provider-quick-actions">
        <div>
          <h2><T>Manage your work</T></h2>
          <p>Access your most important provider tools.</p>
        </div>

        <div className="provider-action-grid">
          <Link
            to={isApproved ? "/provider/requests" : "/provider/profile"}
            className="provider-action-card"
          >
            <div className="provider-action-icon">
              <BriefcaseBusiness size={23} />
            </div>
            <h3><T>{isApproved ? "Find Requests" : "My Profile"}</T></h3>
            <p><T>{isApproved ? "Discover service opportunities." : "Review your provider application."}</T></p>
            <ArrowRight size={17} />
          </Link>

          <Link
            to="/provider/schedule"
            className="provider-action-card"
          >
            <div className="provider-action-icon">
              <CalendarDays size={23} />
            </div>
            <h3><T>My Schedule</T></h3>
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
            <h3><T>My Bookings</T></h3>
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
            <h3><T>My Quotations</T></h3>
            <p>Track offers and customer responses.</p>
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      <section className="provider-activity">
        <div className="provider-section-heading">
          <div>
            <h2><T>Matching service requests</T></h2>
            <p>New opportunities in your selected services and areas.</p>
          </div>
          <Link to="/provider/requests" className="provider-activity-link">
            <T>Browse all requests</T> <ArrowRight size={15} />
          </Link>
        </div>

        {loading ? (
          <div className="provider-empty-state">
            <Clock3 size={28} />
            <p>Loading matching requests...</p>
          </div>
        ) : dashboardData.requests === null ? (
          <div className="provider-empty-state">
            <Clock3 size={28} />
            <h3><T>Requests could not be loaded</T></h3>
            <p>{loadError || "Try opening the request marketplace again."}</p>
            <Link to="/provider/requests" className="provider-profile-button">
              <T>Open request marketplace</T> <ArrowRight size={15} />
            </Link>
          </div>
        ) : openRequests.length === 0 ? (
          <div className="provider-empty-state">
            <Clock3 size={28} />
            <h3>
              {isApproved
                ? "No matching requests right now"
                : "Verification is required"}
            </h3>
            <p>
              {isApproved
                ? "New requests matching your services and areas will appear here."
                : "Once your account is verified, matching service requests will appear here."}
            </p>
          </div>
        ) : (
          <div className="provider-request-feed">
            {openRequests.slice(0, 3).map((request) => (
              <article
                className="provider-request-preview"
                key={request._id}
              >
                <div className="provider-request-preview-main">
                  <span className="provider-request-category">
                    {request.category}
                  </span>
                  <h3>{request.urgent && <span className="visit-urgent"><T>Urgent repair</T> </span>}{request.title || request.category}</h3>
                  <p>{request.description}</p>
                  <span className="provider-request-area">
                    <MapPin size={14} />
                    {request.customArea || request.area || "Dhaka"}
                  </span>
                </div>
                <div className="provider-request-preview-action">
                  <span>
                    {request.budget
                      ? `Budget ৳${Number(request.budget).toLocaleString("en-BD")}`
                      : "Quote requested"}
                  </span>
                  <Link to="/provider/requests">
                    <T>Submit custom quotation</T> <ArrowRight size={14} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default ProviderDashboard;

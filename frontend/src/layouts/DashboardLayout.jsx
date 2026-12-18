import { useContext, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  History,
  HandCoins,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  MessageSquareWarning,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";

import { useAuth } from "../context/useAuth";
import RealtimeContext from "../context/RealtimeContext";
import "./dashboard.css";

const navigation = {
  customer: [
    { label: "Overview", path: "/customer/dashboard", icon: LayoutDashboard },
    { label: "My Requests", path: "/customer/requests", icon: ClipboardList },
    { label: "My Bookings", path: "/customer/bookings", icon: BriefcaseBusiness },
    { label: "Service History", path: "/customer/history", icon: History },
    { label: "Complaints", path: "/customer/complaints", icon: MessageSquareWarning },
    { label: "Find Professionals", path: "/professionals", icon: Search },
    { label: "Messages", path: "/customer/messages", icon: MessageCircle },
    { label: "My Profile", path: "/customer/profile", icon: UserRound },
  ],
  provider: [
    { label: "Overview", path: "/provider/dashboard", icon: LayoutDashboard },
    { label: "Find Requests", path: "/provider/requests", icon: ClipboardList },
    { label: "My Quotations", path: "/provider/quotations", icon: HandCoins },
    { label: "My Bookings", path: "/provider/bookings", icon: BriefcaseBusiness },
    { label: "Service History", path: "/provider/history", icon: History },
    { label: "Review Insights", path: "/provider/reviews", icon: Sparkles },
    { label: "Complaints", path: "/provider/complaints", icon: MessageSquareWarning },
    { label: "My Schedule", path: "/provider/schedule", icon: CalendarDays },
    { label: "Messages", path: "/provider/messages", icon: MessageCircle },
    { label: "My Profile", path: "/provider/profile", icon: UserRound },
  ],
  admin: [
    { label: "Overview", path: "/admin/dashboard", icon: LayoutDashboard },
    { label: "Provider Verification", path: "/admin/providers", icon: ShieldCheck },
    { label: "Complaints", path: "/admin/complaints", icon: MessageSquareWarning },
  ],
};

const realtimeNotificationEvents = [
  { event: "booking:created", title: "A new booking was created" },
  { event: "booking:updated", title: "A booking was updated" },
  { event: "quotation:updated", title: "A quotation was updated" },
  { event: "request:updated", title: "A service request was updated" },
  {
    event: "quotation:outdated",
    title: "A customer changed a request. Your old offer was removed, so you can send a new one.",
    popup: true,
  },
];

function DashboardLayout() {
  const { user, logout } = useAuth();
  const socket = useContext(RealtimeContext);
  const navigate = useNavigate();
  const location = useLocation();
  const notificationPanelRef = useRef(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadQuotationCount, setUnreadQuotationCount] = useState(0);
  const [quotationToast, setQuotationToast] = useState(null);

  const menuItems = navigation[user.role] || [];
  const activeMenuItem = menuItems.find(
    (item) => location.pathname === item.path || location.pathname.startsWith(`${item.path}/`)
  );
  const pageTitle = activeMenuItem?.label || "Workspace";
  const userInitial = user.name?.trim().charAt(0).toUpperCase() || "?";
  const unreadCount = notifications.filter((notification) => !notification.read).length;
  const isViewingCustomerRequests =
    location.pathname === "/customer/requests" ||
    /^\/customer\/requests\/[^/]+\/quotations\/?$/.test(location.pathname);
  const visibleUnreadQuotationCount = isViewingCustomerRequests
    ? 0
    : unreadQuotationCount;

  useEffect(() => {
    if (!socket) return undefined;

<<<<<<< HEAD
    const listeners = realtimeNotificationEvents.map(({ event, title }) => {
      const handler = (payload) => {
        const isNewCustomerQuotation =
          event === "quotation:updated" &&
          payload?.action === "created" &&
          user.role === "customer";
        const notificationTitle = isNewCustomerQuotation
          ? "Someone is interested in your work"
          : title;

        setNotifications((current) => [
          {
            id: `${Date.now()}-${Math.random()}`,
            title: notificationTitle,
=======
    const listeners = realtimeNotificationEvents.map(({ event, title, popup }) => {
      const handler = (payload) => {
        if (popup) setNotificationsOpen(true);
        setNotifications((current) => [
          {
            id: `${Date.now()}-${Math.random()}`,
            title: payload?.message || title,
>>>>>>> main
            createdAt: new Date(),
            read: false,
          },
          ...current,
        ].slice(0, 8));

        if (isNewCustomerQuotation) {
          if (!isViewingCustomerRequests) {
            setUnreadQuotationCount((count) => count + 1);
          }
          setQuotationToast({
            id: Date.now(),
          });
        }
      };

      socket.on(event, handler);
      return { event, handler };
    });

    return () => {
      listeners.forEach(({ event, handler }) => socket.off(event, handler));
    };
  }, [isViewingCustomerRequests, socket, user.role]);

  useEffect(() => {
    if (!quotationToast) return undefined;

    const timeout = setTimeout(() => setQuotationToast(null), 8000);
    return () => clearTimeout(timeout);
  }, [quotationToast]);

  useEffect(() => {
    if (!notificationsOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!notificationPanelRef.current?.contains(event.target)) {
        setNotificationsOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setNotificationsOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [notificationsOpen]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const toggleNotifications = () => {
    setNotificationsOpen((isOpen) => !isOpen);
    setNotifications((current) => current.map((notification) => ({
      ...notification,
      read: true,
    })));
  };

  const clearNotifications = () => setNotifications([]);

  return (
    <div className={`dashboard-layout ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <aside className="dashboard-sidebar">
        <div className="dashboard-sidebar-head">
          <NavLink to="/" className="dashboard-brand" aria-label="HelpLagbe home">
            Help<span>Lagbe</span>
          </NavLink>
          <button
            type="button"
            className="sidebar-collapse-toggle"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed
              ? <ChevronRight size={18} aria-hidden="true" />
              : <ChevronLeft size={18} aria-hidden="true" />}
          </button>
        </div>

        <div className="sidebar-user">
          <div className="sidebar-avatar" aria-hidden="true">{userInitial}</div>
          <div className="sidebar-user-copy">
            <h4>{user.name}</h4>
            <p>{user.role}</p>
          </div>
        </div>

        <p className="sidebar-section-title">WORKSPACE</p>

        <nav className="sidebar-navigation" aria-label="Workspace navigation">
          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                title={sidebarCollapsed ? item.label : undefined}
                aria-label={
                  item.path === "/customer/requests" && visibleUnreadQuotationCount
                    ? `${item.label}, ${visibleUnreadQuotationCount} new quotations`
                    : item.label
                }
                className={({ isActive }) =>
                  `sidebar-link ${isActive ? "active" : ""}`
                }
                onClick={() => {
                  if (item.path === "/customer/requests" || isViewingCustomerRequests) {
                    setUnreadQuotationCount(0);
                  }
                }}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{item.label}</span>
                {item.path === "/customer/requests" && visibleUnreadQuotationCount > 0 && (
                  <span className="sidebar-link-badge" aria-hidden="true">
                    {visibleUnreadQuotationCount > 9 ? "9+" : visibleUnreadQuotationCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <button className="sidebar-link logout-button" onClick={handleLogout}>
            <LogOut size={19} aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div className="dashboard-heading">
            <p>{user.role} workspace</p>
            <h1>{pageTitle}</h1>
          </div>

          <div className="dashboard-header-actions">
            <div className="notification-control" ref={notificationPanelRef}>
              <button
                type="button"
                className="notification-trigger"
                onClick={toggleNotifications}
                aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
                aria-expanded={notificationsOpen}
                aria-controls="dashboard-notifications"
              >
                <Bell size={20} aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="notification-badge" aria-hidden="true">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <section
                  className="notification-popover"
                  id="dashboard-notifications"
                  aria-label="Recent in-app alerts"
                >
                  <div className="notification-popover-heading">
                    <div>
                      <p>IN-APP UPDATES</p>
                      <h2>Notifications</h2>
                    </div>
                    <button
                      type="button"
                      className="notification-close"
                      onClick={() => setNotificationsOpen(false)}
                      aria-label="Close notifications"
                    >
                      <X size={17} aria-hidden="true" />
                    </button>
                  </div>
                  {notifications.length ? (
                    <>
                      <ul className="notification-list">
                        {notifications.map((notification) => (
                          <li key={notification.id} className="notification-item">
                            <span className="notification-item-icon">
                              <Bell size={16} aria-hidden="true" />
                            </span>
                            <span className="notification-item-copy">
                              <strong>{notification.title}</strong>
                              <time>
                                {notification.createdAt.toLocaleTimeString([], {
                                  hour: "numeric",
                                  minute: "2-digit",
                                })}
                              </time>
                            </span>
                          </li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        className="notification-clear"
                        onClick={clearNotifications}
                      >
                        Clear notifications
                      </button>
                    </>
                  ) : (
                    <p className="notification-empty">
                      Booking, quotation, and request updates will appear here.
                    </p>
                  )}
                  <p className="notification-channel-note">
                    This workspace currently displays in-app updates only.
                  </p>
                </section>
              )}
            </div>

            <div className="header-avatar" aria-label={`Signed in as ${user.name}`}>
              {userInitial}
            </div>
          </div>
        </header>

        <section className="dashboard-content">
          <Outlet />
        </section>
      </main>

      {quotationToast && user.role === "customer" && (
        <div className="quotation-live-toast" role="status" aria-live="polite">
          <span className="quotation-live-toast-icon">
            <Bell size={18} aria-hidden="true" />
          </span>
          <span className="quotation-live-toast-copy">
            <strong>Someone is interested in your work</strong>
            <span>A provider sent a new quotation.</span>
          </span>
          <button
            type="button"
            className="quotation-live-toast-action"
            onClick={() => {
              setUnreadQuotationCount(0);
              setQuotationToast(null);
              navigate("/customer/requests");
            }}
          >
            View requests
          </button>
          <button
            type="button"
            className="quotation-live-toast-close"
            onClick={() => setQuotationToast(null)}
            aria-label="Dismiss notification"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

export default DashboardLayout;

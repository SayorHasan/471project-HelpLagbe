import { useCallback, useContext, useEffect, useRef, useState } from "react";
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
  Users,
  UserRound,
  X,
} from "lucide-react";

import { useAuth } from "../context/useAuth";
import RealtimeContext from "../context/RealtimeContext";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/notificationService";
import { getNotificationAction } from "../utils/notificationActions";
import { getPaymentNotices } from "../services/paymentService";
import { getCurrentUser } from "../services/authService";
import { getUnreadMessageCount } from "../services/messageService";
import { getSidebarCounts } from "../services/dashboardService";
import UserAvatar from "../components/common/UserAvatar";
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
    { label: "User Queue", path: "/admin/users", icon: Users },
    { label: "Booking Queue", path: "/admin/bookings", icon: BriefcaseBusiness },
    { label: "Complaints", path: "/admin/complaints", icon: MessageSquareWarning },
    { label: "Audit Log", path: "/admin/audit-logs", icon: ClipboardList },
  ],
};

// Which sidebar link shows which count from /api/dashboard/sidebar-counts.
// Messages uses the existing unread-message state below.
const sidebarBadges = {
  "/customer/requests": { key: "requests", noun: "active requests" },
  "/customer/bookings": { key: "bookings", noun: "upcoming or in-progress bookings" },
  "/customer/complaints": { key: "complaints", noun: "open complaints" },
  "/provider/requests": { key: "requests", noun: "new matching requests" },
  "/provider/quotations": { key: "quotations", noun: "quotations needing attention" },
  "/provider/bookings": { key: "bookings", noun: "upcoming or in-progress bookings" },
  "/provider/complaints": { key: "complaints", noun: "open complaints" },
};

// Existing socket events that can change a count.
const sidebarCountEvents = [
  "opportunities:refresh",
  "request:updated",
  "quotation:updated",
  "booking:created",
  "booking:updated",
  "complaint:updated",
  "new_job_available",
  "notification:new",
];

const formatBadge = (count) => (count > 99 ? "99+" : count);

const realtimeNotificationEvents = [
  { event: "booking:created", title: "A new booking was created" },
  { event: "booking:updated", title: "A booking was updated" },
  { event: "request:updated", title: "A service request was updated" },
  { event: "notification:new", title: "New provider notification", popup: true },
  { event: "new_job_available", title: "New job available", popup: true },
];

const normalizeNotification = (notification, fallbackTitle) => ({
  ...notification,
  id: notification?._id?.toString() || `${Date.now()}-${Math.random()}`,
  persistent: Boolean(notification?._id),
  title: notification?.title || notification?.message || fallbackTitle,
  message: notification?.message || "",
  read: Boolean(notification?.readAt || notification?.read),
  createdAt: new Date(notification?.createdAt || Date.now()),
});

const paymentNoticeId = (notice) =>
  `payment:${notice.bookingId}:${notice.paymentAction}:${new Date(notice.createdAt).getTime()}`;

function readPaymentNoticeIds(key) {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "[]");
    return new Set(Array.isArray(value) ? value : []);
  } catch {
    return new Set();
  }
}

function markPaymentNoticesRead(key, notifications) {
  try {
    const ids = readPaymentNoticeIds(key);
    for (const notification of notifications) {
      if (notification.id.startsWith("payment:")) ids.add(notification.id);
    }
    sessionStorage.setItem(key, JSON.stringify([...ids].slice(-100)));
  } catch {
    // Browser storage is optional; in-memory notifications still work.
  }
}

function DashboardLayout() {
  const { user, logout, updateUser } = useAuth();
  const socket = useContext(RealtimeContext);
  const navigate = useNavigate();
  const location = useLocation();
  const noticeStorageKey = `helplagbe:payment-notices:${user.id || user._id}`;
  const notificationPanelRef = useRef(null);
  const unreadMessageCountsByBooking = useRef(new Map());
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificationPagination, setNotificationPagination] = useState({
    page: 1,
    total: 0,
    totalPages: 0,
  });
  const [loadingMoreNotifications, setLoadingMoreNotifications] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [quotationToast, setQuotationToast] = useState(null);
  const [unreadMessageCount, setUnreadMessageCount] = useState(0);
  const [sidebarCounts, setSidebarCounts] = useState({});

  const menuItems = navigation[user.role] || [];
  const activeMenuItem = menuItems.find(
    (item) => location.pathname === item.path || location.pathname.startsWith(`${item.path}/`)
  );
  const pageTitle = activeMenuItem?.label || "Workspace";
  const unreadCount = notifications.filter((notification) => !notification.read).length;
  const isViewingCustomerRequests =
    location.pathname === "/customer/requests" ||
    /^\/customer\/requests\/[^/]+\/quotations\/?$/.test(location.pathname);

  useEffect(() => {
    if (!["customer", "provider"].includes(user.role)) return undefined;
    let active = true;
    const restoreNotices = async () => {
      try {
        const notices = await getPaymentNotices();
        if (!active) return;
        const seen = readPaymentNoticeIds(noticeStorageKey);
        const restored = notices.flatMap((notice) => {
          const action = getNotificationAction("booking:updated", notice, user.role);
          const id = paymentNoticeId(notice);
          return action ? [{
            id,
            title: action.title,
            path: action.path,
            actionLabel: action.actionLabel,
            createdAt: new Date(notice.createdAt),
            read: seen.has(id),
          }] : [];
        });
        setNotifications((current) => {
          const existing = new Set(current.map((item) => item.id));
          return [...current, ...restored.filter((item) => !existing.has(item.id))]
            .sort((a, b) => b.createdAt - a.createdAt);
        });
      } catch {
        // Live notifications still work if the saved notices cannot be loaded.
      }
    };
    restoreNotices();
    socket?.on("connect", restoreNotices);
    return () => { active = false; socket?.off("connect", restoreNotices); };
  }, [socket, user.role, noticeStorageKey]);

  // Sidebar count badges: one fetch on mount, then a refresh (debounced so a
  // burst of events causes one request) after socket events, reconnects and
  // page changes. No polling.
  useEffect(() => {
    if (!["customer", "provider"].includes(user.role)) return undefined;

    let active = true;
    let version = 0;
    let timer = null;
    const refreshCounts = async () => {
      const current = ++version;
      try {
        const data = await getSidebarCounts();
        if (active && current === version) setSidebarCounts(data);
      } catch {
        // Keep the last known counts; the next event will retry.
      }
    };
    const scheduleRefresh = () => {
      clearTimeout(timer);
      timer = setTimeout(refreshCounts, 250);
    };

    refreshCounts();
    sidebarCountEvents.forEach((event) => socket?.on(event, scheduleRefresh));
    socket?.on("connect", scheduleRefresh);

    return () => {
      active = false;
      clearTimeout(timer);
      sidebarCountEvents.forEach((event) => socket?.off(event, scheduleRefresh));
      socket?.off("connect", scheduleRefresh);
    };
  }, [socket, user.role, user.serviceAreas, user.serviceCategories, location.pathname]);

  useEffect(() => {
    if (!["customer", "provider"].includes(user.role)) return undefined;

    let active = true;
    let requestVersion = 0;
    const currentUserId = String(user.id || user._id);
    const seenMessageIds = new Set();
    const updateTotalUnread = () => {
      setUnreadMessageCount(
        [...unreadMessageCountsByBooking.current.values()].reduce(
          (total, count) => total + count,
          0
        )
      );
    };
    const refreshUnreadCount = async () => {
      const version = ++requestVersion;
      try {
        const data = await getUnreadMessageCount();
        if (!active || version !== requestVersion) return;
        unreadMessageCountsByBooking.current = new Map(
          (data.conversations || []).map((conversation) => [
            String(conversation.bookingId),
            conversation.unreadCount || 0,
          ])
        );
        updateTotalUnread();
        for (const conversation of data.conversations || []) {
          if (conversation.latestMessage?._id) {
            seenMessageIds.add(String(conversation.latestMessage._id));
          }
        }
      } catch {
        if (active) {
          console.error("Unable to refresh unread message count.");
        }
      }
    };
    const handleNewMessage = (message) => {
      const messageId = message?._id ? String(message._id) : "";
      if (!messageId || seenMessageIds.has(messageId)) return;
      seenMessageIds.add(messageId);

      const senderId = String(message.sender?._id || message.sender || "");
      if (senderId === currentUserId) return;

      const bookingId = String(
        message.booking?._id || message.bookingId || message.booking || ""
      );
      unreadMessageCountsByBooking.current.set(
        bookingId,
        (unreadMessageCountsByBooking.current.get(bookingId) || 0) + 1
      );
      updateTotalUnread();
      refreshUnreadCount();
    };
    const handleMessagesRead = (payload) => {
      if (String(payload?.readerId || "") !== currentUserId) return;
      unreadMessageCountsByBooking.current.set(
        String(payload.bookingId || ""),
        0
      );
      updateTotalUnread();
      refreshUnreadCount();
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refreshUnreadCount();
    };

    refreshUnreadCount();
    socket?.on("new_message", handleNewMessage);
    socket?.on("messages_read", handleMessagesRead);
    // A cancelled or completed booking closes its chat, so its unread messages stop counting.
    socket?.on("booking:updated", refreshUnreadCount);
    socket?.on("connect", refreshUnreadCount);
    socket?.io?.on("reconnect", refreshUnreadCount);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("focus", refreshUnreadCount);

    return () => {
      active = false;
      socket?.off("new_message", handleNewMessage);
      socket?.off("messages_read", handleMessagesRead);
      socket?.off("booking:updated", refreshUnreadCount);
      socket?.off("connect", refreshUnreadCount);
      socket?.io?.off("reconnect", refreshUnreadCount);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("focus", refreshUnreadCount);
    };
  }, [socket, user.id, user._id, user.role]);

  useEffect(() => {
    if (!socket) return undefined;

    const listeners = realtimeNotificationEvents.map(({ event, title, popup }) => {
      const handler = (payload) => {
        // An admin just approved this provider: refresh the session so the
        // locked pages open without logging out and in again.
        if (payload?.type === "provider-approved") {
          getCurrentUser()
            .then((response) => updateUser(response.user))
            .catch(() => {});
        }
        const action = getNotificationAction(event, payload, user.role);
        if (event === "request:updated" && user.role === "provider" && !action) {
          return;
        }

        const notificationTitle =
          action?.title || payload?.title || payload?.message || title;
        if (popup || action?.popup) setNotificationsOpen(true);

        const notification = normalizeNotification(
          payload,
          notificationTitle
        );
        if (action) notification.title = notificationTitle;
        if (action) {
          notification.path = action.path;
          notification.actionLabel = action.actionLabel;
        }
        if (payload?.paymentAction && action) {
          notification.id = paymentNoticeId(payload);
          notification.persistent = false;
          notification.read = readPaymentNoticeIds(noticeStorageKey).has(
            notification.id
          );
        }

        setNotifications((current) =>
          [
            notification,
            ...current.filter((item) => item.id !== notification.id),
          ].sort(
            (first, second) =>
              second.createdAt.getTime() - first.createdAt.getTime()
          )
        );

      };

      socket.on(event, handler);
      return { event, handler };
    });

    return () => {
      listeners.forEach(({ event, handler }) => socket.off(event, handler));
    };
  }, [isViewingCustomerRequests, noticeStorageKey, socket, user.role, updateUser]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleQuotationUpdate = (payload) => {
      if (payload?.action === "created" && user.role === "customer") {
        const eventId = [
          "quotation",
          payload.requestId,
          payload.quotationId,
          payload.action,
          payload.eventAt || "",
        ].join(":");
        setQuotationToast({
          id: eventId,
          requestId: payload.requestId,
        });
        return;
      }

      if (
        payload?.action !== "counteroffer" ||
        !["customer", "provider"].includes(user.role) ||
        payload.senderRole === user.role
      ) {
        return;
      }

      const eventId = [
        "quotation",
        payload.requestId,
        payload.quotationId,
        payload.action,
        payload.eventAt || "",
      ].join(":");
      const targetPath =
        user.role === "customer"
          ? `/customer/requests/${payload.requestId}/quotations`
          : `/provider/quotations?requestId=${payload.requestId}&quotationId=${payload.quotationId}`;
      const notification = normalizeNotification(
        {
          ...payload,
          id: eventId,
          title: "New counter-offer received",
          message: `A counter-offer of ৳${Number(payload.price).toLocaleString("en-BD")} was submitted.`,
          createdAt: payload.eventAt || Date.now(),
          path: targetPath,
          actionLabel: "Review offer",
        },
        "New counter-offer received"
      );
      notification.id = eventId;
      notification.persistent = false;
      setNotifications((current) => [
        notification,
        ...current.filter((item) => item.id !== eventId),
      ]);
      setNotificationsOpen(true);
    };

    socket.on("quotation:updated", handleQuotationUpdate);
    return () => socket.off("quotation:updated", handleQuotationUpdate);
  }, [isViewingCustomerRequests, socket, user.role]);

  const loadSavedNotifications = useCallback(
    async (isActive = () => true, page = 1, append = false) => {
      try {
        if (append) setLoadingMoreNotifications(true);
        const data = await getNotifications({ page, limit: 20 });
        if (!isActive()) return;

        setNotificationPagination({
          page: data.page || page,
          total: data.total ?? data.notifications?.length ?? 0,
          totalPages: data.totalPages ?? 1,
        });
        const persistentNotifications = (data.notifications || []).map(
          (notification) =>
            normalizeNotification(notification, "Saved notification")
        );
        setNotifications((current) => {
          const byId = new Map(
            current
              .filter((notification) => notification.persistent)
              .map((notification) => [notification.id, notification])
          );
          for (const notification of persistentNotifications) {
            const existing = byId.get(notification.id);
            if (!existing?.read) byId.set(notification.id, notification);
          }

          return [
            ...byId.values(),
            ...current.filter((notification) => !notification.persistent),
          ].sort(
            (first, second) =>
              second.createdAt.getTime() - first.createdAt.getTime()
          );
        });
        setNotificationError("");
      } catch (error) {
        if (isActive()) {
          setNotificationError(
            error.response?.data?.message ||
              "Unable to load your saved notifications."
          );
        }
      } finally {
        setLoadingMoreNotifications(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!["provider", "customer", "admin"].includes(user.role)) return undefined;

    let active = true;
    const refresh = () => loadSavedNotifications(() => active);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    };

    refresh();
    socket?.on("connect", refresh);
    socket?.io?.on("reconnect", refresh);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("focus", refresh);

    return () => {
      active = false;
      socket?.off("connect", refresh);
      socket?.io?.off("reconnect", refresh);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("focus", refresh);
    };
  }, [loadSavedNotifications, socket, user.role]);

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

  // Opening the panel counts as viewing: saved notifications lose their unread
  // mark (badge and server) without being removed from the list.
  const hasUnreadSaved = notifications.some(
    (notification) => notification.persistent && !notification.read
  );
  const markingViewedRef = useRef(false);
  useEffect(() => {
    if (!notificationsOpen || !hasUnreadSaved || markingViewedRef.current) return;
    markingViewedRef.current = true;
    markAllNotificationsRead()
      .then(() => {
        setNotifications((current) =>
          current.map((notification) =>
            notification.persistent && !notification.read
              ? { ...notification, read: true, readAt: new Date().toISOString() }
              : notification
          )
        );
      })
      .catch(() => {
        // Keep the unread marks; clicking one still marks it read.
      })
      .finally(() => {
        markingViewedRef.current = false;
      });
  }, [notificationsOpen, hasUnreadSaved]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const toggleNotifications = () => {
    markPaymentNoticesRead(noticeStorageKey, notifications);
    setNotifications((current) =>
      current.map((notification) =>
        notification.id.startsWith("payment:")
          ? { ...notification, read: true }
          : notification
      )
    );
    setNotificationsOpen((isOpen) => !isOpen);
  };

  const handleNotificationClick = async (notification) => {
    let readAt = notification.readAt;
    if (notification.persistent && !notification.read) {
      try {
        const result = await markNotificationRead(notification.id);
        readAt = result.notification.readAt;
        setNotificationError("");
      } catch (error) {
        setNotificationError(
          error.response?.data?.message ||
            "Unable to mark this notification as read."
        );
        return;
      }
    }

    setNotifications((current) =>
      current.map((item) =>
        item.id === notification.id
          ? {
              ...item,
              read: true,
              readAt: readAt || item.readAt || new Date().toISOString(),
            }
          : item
      )
    );
    if (notification.id.startsWith("payment:")) {
      markPaymentNoticesRead(noticeStorageKey, [notification]);
    }
    setNotificationsOpen(false);
    const targetPath = notification.targetPath || notification.path;
    if (targetPath) navigate(targetPath);
  };

  const clearNotifications = async () => {
    if (["provider", "customer", "admin"].includes(user.role)) {
      try {
        await markAllNotificationsRead();
      } catch (error) {
        setNotificationError(
          error.response?.data?.message ||
            "Unable to clear your saved notifications."
        );
        return;
      }
    }

    markPaymentNoticesRead(noticeStorageKey, notifications);
    setNotifications([]);
    setNotificationPagination({ page: 1, total: 0, totalPages: 0 });
    setNotificationError("");
  };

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
          <UserAvatar className="sidebar-avatar" user={user} aria-hidden="true" />
          <div className="sidebar-user-copy">
            <h4>{user.name}</h4>
            <p>{user.role}</p>
          </div>
        </div>

        <p className="sidebar-section-title">WORKSPACE</p>

        <nav className="sidebar-navigation" aria-label="Workspace navigation">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const badge = sidebarBadges[item.path];
            const isMessages = item.label === "Messages";
            const badgeCount = isMessages
              ? unreadMessageCount
              : Number(sidebarCounts[badge?.key]) || 0;
            const badgeNoun = isMessages ? "unread messages" : badge?.noun;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                title={sidebarCollapsed ? item.label : undefined}
                aria-label={
                  badgeCount > 0
                    ? `${item.label}, ${badgeCount} ${badgeNoun}`
                    : item.label
                }
                className={({ isActive }) =>
                  `sidebar-link ${isActive ? "active" : ""}`
                }
              >
                <Icon size={19} aria-hidden="true" />
                <span>{item.label}</span>
                {badgeCount > 0 && (
                  <span className="sidebar-link-badge" aria-hidden="true">
                    {formatBadge(badgeCount)}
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
                          <li
                            key={notification.id}
                            className={`notification-item ${notification.read ? "is-read" : ""}`}
                          >
                            <button
                              type="button"
                              className="notification-item-button"
                              onClick={() =>
                                handleNotificationClick(notification)
                              }
                            >
                              <span className="notification-item-icon">
                                <Bell size={16} aria-hidden="true" />
                              </span>
                              <span className="notification-item-copy">
                                <strong>{notification.title}</strong>
                                {notification.message && (
                                  <span>{notification.message}</span>
                                )}
                                <time>
                                  {notification.createdAt.toLocaleTimeString([], {
                                    hour: "numeric",
                                    minute: "2-digit",
                                  })}
                                </time>
                                {notification.actionLabel && (
                                  <span className="notification-action-label">
                                    {notification.actionLabel}
                                  </span>
                                )}
                              </span>
                            </button>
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
                      {notificationPagination.page <
                        notificationPagination.totalPages && (
                        <button
                          type="button"
                          className="notification-clear"
                          onClick={() =>
                            loadSavedNotifications(
                              () => true,
                              notificationPagination.page + 1,
                              true
                            )
                          }
                          disabled={loadingMoreNotifications}
                        >
                          {loadingMoreNotifications
                            ? "Loading…"
                            : "Load more notifications"}
                        </button>
                      )}
                    </>
                  ) : (
                    <p className="notification-empty">
                      No unread notifications.
                    </p>
                  )}
                  {notificationError && (
                    <p className="notification-error" role="alert">
                      {notificationError}
                    </p>
                  )}
                  <p className="notification-channel-note">
                    "Saved notifications remain available when you return."
                  </p>
                </section>
              )}
            </div>

            <UserAvatar className="header-avatar" user={user} aria-label={`Signed in as ${user.name}`} />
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
              setQuotationToast(null);
              navigate(
                `/customer/requests/${quotationToast.requestId}/quotations`
              );
            }}
          >
            Review quotation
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

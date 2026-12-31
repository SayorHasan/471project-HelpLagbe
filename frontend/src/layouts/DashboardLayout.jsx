import { Maintenance, WorkspaceSearch } from "../components/Business";
import { ThemeToggle, WorkspaceGuide } from "../components/Preferences";
import { adminPage, adminWorkspace } from "../utils/adminAccess";
import { Announcement, PushSettings } from "../components/WorkspaceTools";
import { T, LanguageSwitch } from "../Language";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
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
  clearSavedNotifications,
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
<<<<<<< HEAD
import NotificationPopover from "./NotificationPopover";
=======
import { refreshWorkspaceState, subscribeToWorkspaceState } from "../utils/workspaceState";
>>>>>>> 777ea14 (admin fix)
import "./dashboard.css";

const navigation = {
  customer: [
    { label: "Overview", path: "/customer/dashboard", icon: LayoutDashboard },
    { label: "Household records", path: "/customer/household", icon: ClipboardList },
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
    { label: "My business", path: "/provider/business", icon: BriefcaseBusiness },
    { label: "Find Requests", path: "/provider/requests", icon: ClipboardList },
    { label: "My Quotations", path: "/provider/quotations", icon: HandCoins },
    { label: "My Bookings", path: "/provider/bookings", icon: BriefcaseBusiness },
    { label: "Service History", path: "/provider/history", icon: History },
    { label: "Review Insights", path: "/provider/reviews", icon: Sparkles },
    { label: "Complaints", path: "/provider/complaints", icon: MessageSquareWarning },
    { label: "Earnings", path: "/provider/earnings", icon: HandCoins },
    { label: "My Schedule", path: "/provider/schedule", icon: CalendarDays },
    { label: "Messages", path: "/provider/messages", icon: MessageCircle },
    { label: "My Profile", path: "/provider/profile", icon: UserRound },
  ],
  admin: [
    { label: "Overview", path: "/admin/dashboard", icon: LayoutDashboard },
    { label: "Executive dashboard", path: "/admin/executive", icon: Activity },
    { label: "Live Operations", path: "/admin/live", icon: Activity },
    { label: "Global Search", path: "/admin/search", icon: Search },
    { label: "Needs Attention", path: "/admin/attention", icon: MessageSquareWarning },
    { label: "Unmatched Requests", path: "/admin/unmatched", icon: ClipboardList },
    { label: "Business Reports", path: "/admin/reports", icon: HandCoins },
    { label: "Provider Verification", path: "/admin/providers", icon: ShieldCheck },
    { label: "User Queue", path: "/admin/users", icon: Users },
    { label: "Booking Queue", path: "/admin/bookings", icon: BriefcaseBusiness },
    { label: "Dispute Center", path: "/admin/disputes", icon: ShieldCheck },
    { label: "Complaints", path: "/admin/complaints", icon: MessageSquareWarning },
    { label: "Refunds & payouts", path: "/admin/finance", icon: HandCoins },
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
  "/admin/providers": { key: "pendingVerifications", noun: "pending verifications" },
  "/admin/complaints": { key: "complaints", noun: "open complaints" },
};

// Existing socket events that can change a count.
const sidebarCountEvents = [
  "request:updated",
  "quotation:updated",
  "booking:created",
  "booking:updated",
  "complaint:updated",
  "new_job_available",
  "notification:new",
  "admin:workspace-updated",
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
  isRead: Boolean(notification?.isRead || notification?.readAt || notification?.read),
  createdAt: new Date(notification?.createdAt || Date.now()),
});

const paymentNoticeId = (notice) =>
  `payment:${notice.bookingId}:${notice.paymentAction}:${new Date(notice.createdAt).getTime()}`;

function DashboardLayout() {
  const { user, logout, updateUser, workspaceVersion } = useAuth();
  const socket = useContext(RealtimeContext);
  const navigate = useNavigate();
  const location = useLocation();
  const notificationRevision = useRef(0);
  const pendingReads = useRef(new Set());
  const [reading, setReading] = useState(false);
  const [bulkPending, setBulkPending] = useState(false);
  const notificationPanelRef = useRef(null);
  const unreadMessageCountsByBooking = useRef(new Map());
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificationPagination, setNotificationPagination] = useState({
    page: 1,
    unloadedUnread: 0,
    totalPages: 0,
  });
  const [loadingMoreNotifications, setLoadingMoreNotifications] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [quotationToast, setQuotationToast] = useState(null);
  const [unreadMessageCount, setUnreadMessageCount] = useState(0);
  const [sidebarCounts, setSidebarCounts] = useState({});

  const menuItems = (navigation[user.role] || []).filter(item => user.role !== "admin" || adminPage(user,item.path));
  const activeMenuItem = menuItems.find(
    (item) => location.pathname === item.path || location.pathname.startsWith(`${item.path}/`)
  );
  const pageTitle = activeMenuItem?.label || "Workspace";
  // Socket and payment alerts are already in the local list. Only add the
  // saved unread rows that haven't been loaded yet.
  const unreadCount = notifications.filter((item) => !item.isRead).length +
    notificationPagination.unloadedUnread;
  const isViewingCustomerRequests =
    location.pathname === "/customer/requests" ||
    /^\/customer\/requests\/[^/]+\/quotations\/?$/.test(location.pathname);

  useEffect(() => {
    if (!["customer", "provider"].includes(user.role)) return undefined;
    let active = true;
    const restoreNotices = async () => {
      try {
        const revision = notificationRevision.current;
        const notices = await getPaymentNotices();
        if (!active || revision !== notificationRevision.current || pendingReads.current.has("all")) return;
        const restored = notices.flatMap((notice) => {
          const action = getNotificationAction("booking:updated", notice, user.role);
          const id = notice.id || paymentNoticeId(notice);
          return action ? [{
            id,
            title: action.title,
            path: action.path,
            actionLabel: action.actionLabel,
            createdAt: new Date(notice.createdAt),
            paymentAction: notice.paymentAction,
            isRead: Boolean(notice.isRead),
          }] : [];
        });
        setNotifications((current) => {
          const byId = new Map(current.map((item) => [item.id, item]));
          for (const notice of restored) {
            if (!pendingReads.current.has(notice.id)) byId.set(notice.id, notice);
          }
          return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
        });
      } catch {
        // Live notifications still work if the saved notices cannot be loaded.
      }
    };
    restoreNotices();
    socket?.on("connect", restoreNotices);
    return () => { active = false; socket?.off("connect", restoreNotices); };
  }, [socket, user.role, workspaceVersion]);

  // Sidebar count badges: one fetch on mount, then a refresh (debounced so a
  // burst of events causes one request) after socket events, reconnects and
  // page changes. No polling.
  useEffect(() => {
    if (!["customer", "provider", "admin"].includes(user.role)) return undefined;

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
    const handleWorkspaceEvent = () => {
      if (user.role === "admin") refreshWorkspaceState();
      else scheduleRefresh();
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") handleWorkspaceEvent();
    };

<<<<<<< HEAD
    refreshCounts();
    sidebarCountEvents.forEach((event) => socket?.on(event, scheduleRefresh));
    socket?.on("connect", scheduleRefresh);
=======
    scheduleRefresh();
    const unsubscribe = subscribeToWorkspaceState(scheduleRefresh);
    sidebarCountEvents.forEach((event) => socket?.on(event, handleWorkspaceEvent));
    socket?.on("connect", handleWorkspaceEvent);
    socket?.io?.on("reconnect", handleWorkspaceEvent);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("focus", handleWorkspaceEvent);
>>>>>>> 777ea14 (admin fix)

    return () => {
      active = false;
      clearTimeout(timer);
      unsubscribe();
      sidebarCountEvents.forEach((event) => socket?.off(event, handleWorkspaceEvent));
      socket?.off("connect", handleWorkspaceEvent);
      socket?.io?.off("reconnect", handleWorkspaceEvent);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("focus", handleWorkspaceEvent);
    };
  }, [socket, user.role, workspaceVersion, location.pathname]);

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
  }, [socket, user.id, user._id, user.role, workspaceVersion]);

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
        notification.event = event;
        if (action) notification.title = notificationTitle;
        if (!action && payload?.bookingId && event.startsWith("booking:")) {
          notification.path = `/${user.role}/bookings/${payload.bookingId}`;
          notification.actionLabel = "View booking";
        }
        if (action) {
          notification.path = action.path;
          notification.actionLabel = action.actionLabel;
        }
        if (payload?.paymentAction && action) {
          notification.id = paymentNoticeId(payload);
          notification.persistent = false;
        }

        setNotifications((current) =>
          [
            current.find((item) => item.id === notification.id && item.isRead) || notification,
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
  }, [isViewingCustomerRequests, socket, user.role, updateUser]);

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
        const revision = notificationRevision.current;
        const data = await getNotifications({ page, limit: 20 });
        if (!isActive() || revision !== notificationRevision.current || pendingReads.current.size) return;

        const persistentNotifications = (data.notifications || []).map(
          (notification) =>
            normalizeNotification(notification, "Saved notification")
        );
        const pageUnread = persistentNotifications.filter((item) => !item.isRead).length;
        setNotificationPagination((previous) => ({
          page: data.page || page,
          unloadedUnread: page >= data.totalPages ? 0 : Math.max(0,
            (append ? previous.unloadedUnread : data.unreadCount ?? data.total ?? 0) - pageUnread
          ),
          totalPages: data.totalPages ?? 1,
        }));
        setNotifications((current) => {
          const byId = new Map(
            current
              .filter((notification) => append && notification.persistent)
              .map((notification) => [notification.id, notification])
          );
          for (const notification of persistentNotifications) {
            byId.set(notification.id, notification);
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
  }, [loadSavedNotifications, socket, user.role, workspaceVersion]);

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

  const handleNotificationClick = async (notification) => {
    const { id, persistent, isRead } = notification;
    const target = notification.targetPath || notification.path;
    if (target) {
      setNotificationsOpen(false);
      navigate(target);
    }
    if (isRead || pendingReads.current.has(id) || bulkPending) return;

    const updateRead = (value) => {
      setNotifications((current) => current.map((item) =>
        item.id === id ? { ...item, isRead: value } : item
      ));
    };

    updateRead(true);
    setNotificationError("");
    // Socket-only events without a server record live for this session.
    if (!persistent && !id.startsWith("payment:")) return;
    pendingReads.current.add(id);
    setReading(true);
    notificationRevision.current += 1;
    try {
      await markNotificationRead(id);
    } catch {
      updateRead(false);
      setNotificationError("Could not mark the notification as read. Please try again.");
    } finally {
      notificationRevision.current += 1;
      pendingReads.current.delete(id);
      setReading(pendingReads.current.size > 0);
    }
  };

  const updateAllNotifications = async (clear) => {
    if (clear && !window.confirm("Clear all notifications? This cannot be undone.")) return;
    if (bulkPending || pendingReads.current.size) return;
    const previous = notificationPagination;
    const affected = new Set(notifications.filter((item) => !item.isRead).map((item) => item.id));
    setBulkPending(true);
    pendingReads.current.add("all");
    notificationRevision.current += 1;
    setNotificationError("");
    if (!clear) {
      setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
      setNotificationPagination((current) => ({ ...current, unloadedUnread: 0 }));
    }
    try {
      if (clear) {
        const ids = new Set(notifications.map((item) => item.id));
        await clearSavedNotifications();
        setNotifications((current) => current.filter((item) => !ids.has(item.id)));
        setNotificationPagination({ page: 1, unloadedUnread: 0, totalPages: 0 });
      } else {
        await markAllNotificationsRead();
      }
    } catch {
      if (!clear) {
        setNotificationPagination(previous);
        setNotifications((current) => current.map((item) =>
          affected.has(item.id) ? { ...item, isRead: false } : item
        ));
      }
      setNotificationError("Could not update notifications. Please try again.");
    } finally {
      notificationRevision.current += 1;
      pendingReads.current.delete("all");
      setBulkPending(false);
    }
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
            <p><T>{user.role === "admin" ? adminWorkspace(user).label : user.role}</T></p>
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
                <span><T>{item.label}</T></span>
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
            <span><T>Log out</T></span>
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div className="dashboard-heading">
            <p><T>{user.role}</T> <T>workspace</T></p>
            <h1><T>{pageTitle}</T></h1>
          </div>

          <div className="dashboard-header-actions">
            <WorkspaceSearch menu={menuItems} user={user} />
            <ThemeToggle />
            <LanguageSwitch />
            <div className="notification-control" ref={notificationPanelRef}>
              <button
                type="button"
                className="notification-trigger"
                onClick={() => setNotificationsOpen((open) => !open)}
                aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
                aria-expanded={notificationsOpen}
                aria-controls="dashboard-notifications"
              >
                <Bell size={20} aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="notification-badge" aria-hidden="true">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <NotificationPopover
                  notifications={notifications}
                  unreadCount={unreadCount}
                  onClick={handleNotificationClick}
                  onClose={() => setNotificationsOpen(false)}
                  onReadAll={() => updateAllNotifications(false)}
                  onClear={() => updateAllNotifications(true)}
                  busy={bulkPending || reading}
                  error={notificationError}
                  hasMore={notificationPagination.page < notificationPagination.totalPages}
                  loadingMore={loadingMoreNotifications}
                  onLoadMore={() => loadSavedNotifications(() => true, notificationPagination.page + 1, true)}
                />
              )}
            </div>

            <UserAvatar className="header-avatar" user={user} aria-label={`Signed in as ${user.name}`} />
          </div>
        </header>

        <section className="dashboard-content">
          <Maintenance />
          <Announcement />
          {location.pathname.endsWith("/dashboard") && <WorkspaceGuide key={user.id || user._id} user={user} menu={menuItems}/>}
          <Outlet />
          {location.pathname.endsWith("/profile") && <PushSettings />}
        </section>
      </main>

      {user.role !== "admin" && !location.pathname.includes("/messages") &&
        <nav className="workspace-dock" aria-label="Quick navigation">
          {menuItems.filter(item => ["Overview","My Requests","Find Requests","My Bookings","Messages","My Profile"].includes(item.label))
            .map(({ path,label,icon:Icon }) => <NavLink key={path} to={path}><Icon size={19} /><span><T>{label}</T></span></NavLink>)}
        </nav>}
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
            <T>Review quotation</T>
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

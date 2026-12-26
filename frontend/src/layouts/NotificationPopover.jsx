import { T } from "../Language";
import {
  BriefcaseBusiness, CalendarDays, CheckCheck, ClipboardList, HandCoins,
  MessageCircle, MessageSquareWarning, ShieldCheck, X,
} from "lucide-react";

function NotificationIcon({ item }) {
  const kind = [item.type, item.event, item.targetPath, item.path].join(" ");
  if (item.paymentAction || /payment|quotation/.test(kind)) return <HandCoins size={20} />;
  if (/complaint/.test(kind)) return <MessageSquareWarning size={20} />;
  if (/chat|message/.test(kind)) return <MessageCircle size={20} />;
  if (/booking/.test(kind)) return <CalendarDays size={20} />;
  if (/request|job/.test(kind)) return <BriefcaseBusiness size={20} />;
  if (/provider|verification/.test(kind)) return <ShieldCheck size={20} />;
  return <ClipboardList size={20} />;
}

export default function NotificationPopover({
  notifications, unreadCount, onClick, onClose, onReadAll, onClear,
  busy, error, hasMore, loadingMore, onLoadMore,
}) {
  return (
    <section className="notification-popover" id="dashboard-notifications" aria-label="Notifications">
      <div className="notification-popover-heading">
        <h2><T>Notifications</T></h2>
        {unreadCount > 0 && (
          <button type="button" className="notification-read-all" disabled={busy} onClick={onReadAll}>
            <CheckCheck size={16} aria-hidden="true" /> <T>Mark all as read</T>
          </button>
        )}
        <button type="button" className="notification-close" onClick={onClose} aria-label="Close notifications">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {error && <p className="notification-error" role="alert">{error}</p>}
      {notifications.length ? (
        <>
          <ul className="notification-list">
            {notifications.map((item) => (
              <li key={item.id} className={`notification-item ${item.isRead ? "is-read" : "is-unread"}`}>
                <button type="button" className="notification-item-button" onClick={() => onClick(item)}>
                  <span className="notification-item-icon" aria-hidden="true">
                    <NotificationIcon item={item} />
                  </span>
                  <span className="notification-item-copy">
                    <strong>{item.title}</strong>
                    {item.message && item.message !== item.title && <span>{item.message}</span>}
                    <time>{item.createdAt.toLocaleString([], {
                      month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
                    })}</time>
                    {item.actionLabel && <span className="notification-action-label">{item.actionLabel}</span>}
                  </span>
                  {!item.isRead && <span className="notification-dot" role="img" aria-label="Unread" />}
                </button>
              </li>
            ))}
            {hasMore && (
              <li>
                <button type="button" className="notification-clear" disabled={loadingMore || busy} onClick={onLoadMore}>
                  {loadingMore ? "Loading…" : "Load more notifications"}
                </button>
              </li>
            )}
          </ul>
          <button type="button" className="notification-clear" onClick={onClear} disabled={busy}>
            <T>Clear notifications</T>
          </button>
        </>
      ) : (
        <p className="notification-empty">No notifications yet.</p>
      )}
    </section>
  );
}

import { T } from "../../Language";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarDays,
  MessageCircle,
  UserRound,
} from "lucide-react";

import { useAuth } from "../../context/useAuth";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import {
  getCustomerBookings,
  getProviderBookings,
} from "../../services/bookingService";
import { getUnreadMessageCount } from "../../services/messageService";
import "./message-center.css";

const getBookingId = (message) =>
  String(message?.booking?._id || message?.bookingId || message?.booking || "");
const getSenderId = (message) =>
  String(message?.sender?._id || message?.sender || "");
const getMessageActivity = (booking) =>
  new Date(
    booking.latestMessage?.createdAt ||
      booking.updatedAt ||
      booking.startTime ||
      0
  ).getTime();
const sortByLatestActivity = (conversations) =>
  [...conversations].sort(
    (first, second) => getMessageActivity(second) - getMessageActivity(first)
  );

const formatDate = (date) => {
  if (!date) return "Schedule not available";
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) return "Schedule not available";
  return parsedDate.toLocaleDateString("en-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  });
};

function MessageCenter() {
  const { user } = useAuth();
  const socket = useRealtimeSocket();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const bookingsRef = useRef([]);
  const pendingMessages = useRef(new Map());
  const seenMessageIds = useRef(new Set());
  const conversationRefreshVersion = useRef(0);
  const isProvider = user.role === "provider";
  const userId = String(user.id || user._id);

  useEffect(() => {
    let active = true;
    const fetchBookings = isProvider ? getProviderBookings : getCustomerBookings;

    const refreshConversations = async () => {
      const version = ++conversationRefreshVersion.current;
      try {
        const [data, unreadData] = await Promise.all([
          fetchBookings(),
          getUnreadMessageCount(),
        ]);
        if (!active || version !== conversationRefreshVersion.current) return;

        const conversationData = new Map(
          (unreadData.conversations || []).map((conversation) => [
            String(conversation.bookingId),
            conversation,
          ])
        );
        let conversations = (data.bookings || [])
          .filter((booking) =>
            ["confirmed", "in-progress"].includes(booking.status)
          )
          .map((booking) => {
            const details = conversationData.get(String(booking._id));
            return {
              ...booking,
              latestMessage: details?.latestMessage || null,
              unreadCount: details?.unreadCount || 0,
            };
          });

        for (const booking of conversations) {
          if (booking.latestMessage?._id) {
            seenMessageIds.current.add(String(booking.latestMessage._id));
          }
        }
        const unmatchedMessages = new Map();
        for (const [bookingId, messages] of pendingMessages.current) {
          const index = conversations.findIndex(
            (booking) => String(booking._id) === bookingId
          );
          if (index < 0) {
            unmatchedMessages.set(bookingId, messages);
            continue;
          }
          for (const message of messages) {
            const currentLatest = conversations[index].latestMessage;
            const latestTime = new Date(currentLatest?.createdAt || 0).getTime();
            const messageTime = new Date(message.createdAt || 0).getTime();
            const isNewer =
              messageTime > latestTime ||
              (messageTime === latestTime &&
                String(message._id) > String(currentLatest?._id || ""));
            if (isNewer) {
              conversations[index] = {
                ...conversations[index],
                latestMessage: message,
                unreadCount:
                  conversations[index].unreadCount +
                  (getSenderId(message) !== userId ? 1 : 0),
              };
            }
            seenMessageIds.current.add(String(message._id));
          }
        }
        pendingMessages.current = unmatchedMessages;
        conversations = sortByLatestActivity(conversations);
        bookingsRef.current = conversations;
        setBookings(conversations);
        setError("");
      } catch (requestError) {
        if (active && version === conversationRefreshVersion.current) {
          setError(
            requestError.response?.data?.message ||
              "Unable to load your active service conversations."
          );
        }
      } finally {
        if (active && version === conversationRefreshVersion.current) {
          setLoading(false);
        }
      }
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refreshConversations();
    };

    refreshConversations();
    socket?.on("connect", refreshConversations);
    socket?.io?.on("reconnect", refreshConversations);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("focus", refreshConversations);
    return () => {
      active = false;
      socket?.off("connect", refreshConversations);
      socket?.io?.off("reconnect", refreshConversations);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("focus", refreshConversations);
    };
  }, [isProvider, socket, userId]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleNewMessage = (message) => {
      const messageId = message?._id ? String(message._id) : "";
      const bookingId = getBookingId(message);
      if (!messageId || !bookingId || seenMessageIds.current.has(messageId)) {
        return;
      }
      seenMessageIds.current.add(messageId);

      const current = bookingsRef.current;
      if (!current.some((booking) => String(booking._id) === bookingId)) {
        const queued = pendingMessages.current.get(bookingId) || [];
        pendingMessages.current.set(bookingId, [...queued, message]);
        return;
      }

      conversationRefreshVersion.current += 1;
      const isOwnMessage = getSenderId(message) === userId;
      const updated = sortByLatestActivity(
        current.map((booking) =>
          String(booking._id) === bookingId
            ? {
                ...booking,
                latestMessage: message,
                unreadCount: booking.unreadCount + (isOwnMessage ? 0 : 1),
              }
            : booking
        )
      );
      bookingsRef.current = updated;
      setBookings(updated);
    };

    const handleMessagesRead = (payload) => {
      const bookingId = String(payload?.bookingId || "");
      const readerId = String(payload?.readerId || "");
      conversationRefreshVersion.current += 1;
      const readIds = new Set((payload?.messageIds || []).map(String));
      const updated = bookingsRef.current.map((booking) => {
        if (String(booking._id) !== bookingId) return booking;
        const latestMessage = booking.latestMessage;
        const latestWasRead =
          latestMessage?._id && readIds.has(String(latestMessage._id));
        return {
          ...booking,
          unreadCount: readerId === userId ? 0 : booking.unreadCount,
          latestMessage:
            latestWasRead && readerId !== userId
              ? {
                  ...latestMessage,
                  readBy: [
                    ...new Set([
                      ...(latestMessage.readBy || []).map((id) =>
                        String(id?._id || id)
                      ),
                      readerId,
                    ]),
                  ],
                }
              : latestMessage,
        };
      });
      bookingsRef.current = updated;
      setBookings(updated);
    };

    socket.on("new_message", handleNewMessage);
    socket.on("messages_read", handleMessagesRead);
    return () => {
      socket.off("new_message", handleNewMessage);
      socket.off("messages_read", handleMessagesRead);
    };
  }, [socket, userId]);

  const emptyAction = isProvider
    ? { to: "/provider/requests", label: "Find service requests" }
    : { to: "/professionals", label: "Find a professional" };

  return (
    <div className="message-center-page">
      <header className="message-center-header">
        <div>
          <span className="dashboard-eyebrow">
            {isProvider ? "PROVIDER WORKSPACE" : "CUSTOMER WORKSPACE"}
          </span>
          <h1><T>Messages</T></h1>
          <p>
            Continue conversations with the other person in your active
            service bookings.
          </p>
        </div>
        <span className="message-center-count">
          <MessageCircle size={16} aria-hidden="true" />
          {loading
            ? "Loading chats"
            : `${bookings.length} active ${bookings.length === 1 ? "chat" : "chats"}`}
        </span>
      </header>

      {error && (
        <div className="message-center-alert" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="message-center-state">
          <MessageCircle size={28} />
          <p>Loading your conversations...</p>
        </div>
      ) : error ? null : bookings.length === 0 ? (
        <div className="message-center-state">
          <span className="message-center-empty-icon">
            <MessageCircle size={26} />
          </span>
          <h2><T>No active conversations</T></h2>
          <p>
            Messages are available for confirmed and in-progress bookings.
            When you have an active service, its chat will appear here.
          </p>
          <Link to={emptyAction.to}>{emptyAction.label}</Link>
        </div>
      ) : (
        <section className="message-conversation-list" aria-label="Active conversations">
          {bookings.map((booking) => {
            const otherPerson = isProvider
              ? booking.customer
              : booking.provider;
            const title =
              booking.request?.title ||
              booking.jobTitle ||
              "Service conversation";
            const status =
              booking.status === "in-progress" ? "In progress" : "Upcoming";
            const unreadCount = booking.unreadCount || 0;
            const latestMessage = booking.latestMessage;
            const latestPreview = latestMessage?.text
              ? latestMessage.text
              : latestMessage?.imageUrl
                ? "Shared a photo"
                : "No messages yet";

            return (
              <Link
                className={`message-conversation-card ${unreadCount ? "has-unread" : ""}`}
                key={booking._id}
                to={`/workspace/${booking._id}`}
              >
                <span className="message-conversation-icon">
                  <MessageCircle size={20} aria-hidden="true" />
                </span>
                <span className="message-conversation-copy">
                  <span className="message-conversation-heading">
                    <strong>{title}</strong>
                    <span className={`message-booking-status ${booking.status}`}>
                      {status}
                    </span>
                  </span>
                  <span className="message-conversation-meta">
                    <span><UserRound size={14} />{otherPerson?.name || "Service participant"}</span>
                    <span><CalendarDays size={14} />{formatDate(booking.startTime)}</span>
                  </span>
                  <span className="message-conversation-preview">
                    <strong>
                      {latestMessage?.sender?.name || otherPerson?.name || "Conversation"}
                    </strong>
                    <span>{latestPreview}</span>
                  </span>
                </span>
                <span className="message-conversation-trailing">
                  {unreadCount > 0 && (
                    <>
                      <span className="message-unread-dot" aria-hidden="true" />
                      <span
                        className="message-unread-count"
                        aria-label={`${unreadCount} unread messages`}
                      >
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    </>
                  )}
                  <ArrowUpRight
                    className="message-conversation-arrow"
                    size={19}
                    aria-hidden="true"
                  />
                </span>
              </Link>
            );
          })}
        </section>
      )}
    </div>
  );
}

export default MessageCenter;

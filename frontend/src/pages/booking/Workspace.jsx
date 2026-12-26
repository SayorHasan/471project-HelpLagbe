import { T } from "../../Language";
// frontend/src/pages/booking/Workspace.jsx
// MODULE 2: Service Workspace — chat + image sharing for one confirmed booking
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  getWorkspace,
  getWorkspaceImage,
  sendMessage,
  shareImage,
} from "../../services/workspaceService";
import { markMessagesRead } from "../../services/messageService";
import api from "../../services/api";
import { useAuth } from "../../context/useAuth";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import "../professional-shared.css";
import "./workspace.css";

const MESSAGE_PAGE_SIZE = 50;

const fetchMessages = async (bookingId, page = 1) => {
  const response = await api.get(`/workspaces/${bookingId}/messages`, {
    params: { page, limit: MESSAGE_PAGE_SIZE },
  });
  return response.data;
};

const mergeMessages = (current, incoming) => {
  const messagesById = new Map(current.map((message) => [message._id, message]));
  for (const message of incoming) {
    if (message?._id) messagesById.set(message._id, message);
  }
  return [...messagesById.values()].sort(
    (left, right) =>
      new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime()
  );
};

function WorkspaceImage({ bookingId, imageUrl }) {
  const [src, setSrc] = useState("");

  useEffect(() => {
    let active = true;
    let objectUrl;
    const filename = imageUrl?.split("/").pop();
    if (!filename) return undefined;

    getWorkspaceImage(bookingId, filename)
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (active) {
          setSrc(objectUrl);
        } else {
          URL.revokeObjectURL(objectUrl);
        }
      })
      .catch(() => {
        if (active) setSrc("");
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [bookingId, imageUrl]);

  if (!src) return <span className="om-sub">Loading shared photo...</span>;

  return (
    <a href={src} target="_blank" rel="noreferrer">
      <img src={src} alt="Shared in workspace" />
    </a>
  );
}

export default function Workspace({ embedded = false }) {
  const { bookingId } = useParams();
  const { user } = useAuth();
  const currentUserId = String(user.id || user._id || "");
  const socket = useRealtimeSocket();
  const [booking, setBooking] = useState(null);
  const [myId, setMyId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [totalPages, setTotalPages] = useState(0);
  const [nextOlderPage, setNextOlderPage] = useState(2);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const chatEnd = useRef(null);
  const chatContainer = useRef(null);
  const messagesRef = useRef([]);
  const lastScrolledMessageId = useRef(null);
  const historyVersion = useRef(0);
  const shouldAutoScroll = useRef(true);
  const [newMessageCount, setNewMessageCount] = useState(0);

  const updateMessages = useCallback((incoming) => {
    const updated = mergeMessages(messagesRef.current, incoming);
    messagesRef.current = updated;
    setMessages(updated);
  }, []);

  const markThreadRead = useCallback(async () => {
    try {
      await markMessagesRead(bookingId);
    } catch (err) {
      setError(
        err.response?.data?.message || "Could not mark messages as read."
      );
    }
  }, [bookingId]);

  useEffect(() => {
    let active = true;
    getWorkspace(bookingId)
      .then((data) => {
        if (!active) return;
        setBooking(data.booking);
        setMyId(data.me || null);
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.message || "Could not open workspace.");
        }
      });
    return () => {
      active = false;
    };
  }, [bookingId, updateMessages]);

  useEffect(() => {
    let active = true;
    const loadInitialMessages = async () => {
      const currentVersion = historyVersion.current;
      try {
        const data = await fetchMessages(bookingId);
        if (active) {
          updateMessages(data.items || []);
          if (document.visibilityState === "visible") {
            await markThreadRead();
          }
          if (currentVersion === historyVersion.current) {
            setTotalPages(data.totalPages || 0);
            setNextOlderPage(2);
          }
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || "Could not load messages.");
        }
      }
    };

    const markWhenVisible = () => {
      if (document.visibilityState === "visible") markThreadRead();
    };
    document.addEventListener("visibilitychange", markWhenVisible);
    window.addEventListener("focus", markWhenVisible);

    if (!socket) {
      loadInitialMessages();
      return () => {
        active = false;
        document.removeEventListener("visibilitychange", markWhenVisible);
        window.removeEventListener("focus", markWhenVisible);
      };
    }

    let hasConnected = false;

    const catchUp = async () => {
      const currentVersion = ++historyVersion.current;
      const oldestKnownId = messagesRef.current[0]?._id;
      let page = 1;
      let totalPages = 1;
      let foundOldest = false;

      try {
        while (active && page <= totalPages && !foundOldest) {
          const data = await fetchMessages(bookingId, page);
          if (!active) return;
          const items = data.items || [];
          updateMessages(items);
          foundOldest = oldestKnownId
            ? items.some(
                (message) => String(message._id) === String(oldestKnownId)
              )
            : false;
          totalPages = data.totalPages;
          page += 1;
        }
        if (active && currentVersion === historyVersion.current) {
          setTotalPages(totalPages);
          setNextOlderPage(page);
          if (document.visibilityState === "visible") {
            await markThreadRead();
          }
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || "Could not catch up on messages.");
        }
      }
    };

    const handleConnect = () => {
      const isReconnect = hasConnected;
      hasConnected = true;
      socket.emit("workspace:join", bookingId, (response) => {
        if (!active) return;
        if (!response?.success) {
          setError(response?.message || "Could not join workspace chat.");
          return;
        }
        if (isReconnect) {
          catchUp();
        } else {
          loadInitialMessages();
        }
      });
    };
    const handleMessage = (message) => {
      if (!message?._id) return;
      const alreadyPresent = messagesRef.current.some(
        (current) => String(current._id) === String(message._id)
      );
      updateMessages([message]);

      const senderId = String(message.sender?._id || message.sender || "");
      if (!alreadyPresent && senderId !== currentUserId) {
        if (!shouldAutoScroll.current) {
          setNewMessageCount((count) => count + 1);
        }
        if (document.visibilityState === "visible") markThreadRead();
      }
    };
    const handleMessagesRead = (payload) => {
      if (String(payload?.bookingId || "") !== String(bookingId)) return;
      const readIds = new Set((payload.messageIds || []).map(String));
      const updated = messagesRef.current.map((message) =>
        readIds.has(String(message._id))
          ? {
              ...message,
              readBy: [
                ...new Set([
                  ...(message.readBy || []).map((id) =>
                    String(id?._id || id)
                  ),
                  String(payload.readerId || ""),
                ]),
              ],
            }
          : message
      );
      updateMessages(updated);
    };

    socket.on("connect", handleConnect);
    socket.on("new_message", handleMessage);
    socket.on("messages_read", handleMessagesRead);
    if (socket.connected) handleConnect();

    return () => {
      active = false;
      socket.off("connect", handleConnect);
      socket.off("new_message", handleMessage);
      socket.off("messages_read", handleMessagesRead);
      document.removeEventListener("visibilitychange", markWhenVisible);
      window.removeEventListener("focus", markWhenVisible);
      if (socket.connected) socket.emit("workspace:leave", bookingId);
    };
  }, [bookingId, currentUserId, markThreadRead, socket, updateMessages]);

  useEffect(() => {
    const newestMessageId = messages[messages.length - 1]?._id ?? null;
    if (newestMessageId === lastScrolledMessageId.current) return;
    lastScrolledMessageId.current = newestMessageId;
    if (shouldAutoScroll.current) {
      chatEnd.current?.scrollIntoView({ behavior: "smooth" });
      setNewMessageCount(0);
    }
  }, [messages]);

  const handleChatScroll = () => {
    const container = chatContainer.current;
    if (!container) return;
    shouldAutoScroll.current =
      container.scrollHeight - container.scrollTop - container.clientHeight < 80;
    if (shouldAutoScroll.current) setNewMessageCount(0);
  };

  const jumpToLatest = () => {
    shouldAutoScroll.current = true;
    setNewMessageCount(0);
    chatEnd.current?.scrollIntoView({ behavior: "smooth" });
  };

  const handleLoadOlder = async () => {
    if (loadingOlder || nextOlderPage > totalPages) return;

    setLoadingOlder(true);
    try {
      const data = await fetchMessages(bookingId, nextOlderPage);
      const items = data.items || [];
      updateMessages(items);
      setTotalPages(data.totalPages || 0);
      setNextOlderPage((page) => page + 1);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load older messages.");
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    try {
      let data;
      if (file) {
        data = await shareImage(bookingId, file, text);
        setFile(null);
      } else if (text.trim()) {
        data = await sendMessage(bookingId, text);
      } else {
        return;
      }
      if (data?.message) {
        shouldAutoScroll.current = true;
        updateMessages([data.message]);
      }
      setText("");
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not send.");
    }
  };

  const workspaceClassName = embedded ? "om-ws om-ws-embedded" : "om-ws";

  if (error && !booking) return <div className={workspaceClassName}><div className="om-error">{error}</div></div>;
  if (!booking) return <div className={workspaceClassName}><div className="om-loading">Opening workspace...</div></div>;

  return (
    <div className={workspaceClassName}>
      <div className="om-ws-head">
        <div>
          <h2>{booking.jobTitle || "Service workspace"}</h2>
          <p className="om-sub">
            Customer: {booking.customer.name} &middot; Provider: {booking.provider.name}
          </p>
        </div>
        <div className="om-ws-actions">
          <span className="om-status">{booking.status}</span>
          {!embedded && (
            <Link
              className="om-back-link"
              to={user.role === "provider" ? "/provider/messages" : "/customer/messages"}
            >
              <T>Back to messages</T>
            </Link>
          )}
        </div>
      </div>

      <div className="om-chat" ref={chatContainer} onScroll={handleChatScroll}>
        {nextOlderPage <= totalPages && (
          <button
            className="om-btn"
            type="button"
            onClick={handleLoadOlder}
            disabled={loadingOlder}
          >
            {loadingOlder ? "Loading..." : "Load older messages"}
          </button>
        )}
        {messages.length === 0 && (
          <p className="om-sub om-no-messages">No messages yet. Say hello!</p>
        )}
        {messages.map((m) => {
          const mine = myId ? m.sender?._id === myId : m.sender?.role === "customer";
          const otherParticipantId =
            String(booking.customer?._id) === String(myId)
              ? String(booking.provider?._id)
              : String(booking.customer?._id);
          const wasReadByOtherParticipant =
            mine &&
            (m.readBy || []).some(
              (readerId) =>
                String(readerId?._id || readerId) === otherParticipantId
            );
          return (
            <div key={m._id} className={`om-msg ${mine ? "mine" : "theirs"}`}>
              <div className="om-bubble">
                {m.text && <div>{m.text}</div>}
                {m.imageUrl && (
                  <WorkspaceImage bookingId={bookingId} imageUrl={m.imageUrl} />
                )}
              </div>
              <span className="om-meta">
                <span>
                  {m.sender?.name} &middot; {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
                {wasReadByOtherParticipant && (
                  <span className="om-read-receipt">Seen</span>
                )}
              </span>
            </div>
          );
        })}
        <div ref={chatEnd} />
        {newMessageCount > 0 && (
          <button
            className="om-new-messages"
            type="button"
            onClick={jumpToLatest}
          >
            {newMessageCount > 1
              ? `${newMessageCount} new messages`
              : "New message"}{" "}
            ↓
          </button>
        )}
      </div>

      <form className="om-composer" onSubmit={handleSend}>
        <label className="om-attach">
          <T>Photo</T>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files[0] || null)} />
        </label>
        <input type="text" maxLength={2000} placeholder={file ? "Add a caption (optional)" : "Type a message"} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="om-btn" type="submit" disabled={!text.trim() && !file}><T>Send</T></button>
      </form>
      {file && <p className="om-file-name">Selected photo: {file.name}</p>}
      {error && <p className="om-error om-inline-error">{error}</p>}
    </div>
  );
}

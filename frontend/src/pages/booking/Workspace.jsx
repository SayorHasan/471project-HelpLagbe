// frontend/src/pages/booking/Workspace.jsx
// MODULE 2: Service Workspace — chat + image sharing for one confirmed booking
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  getWorkspace,
  getMessages,
  getWorkspaceImage,
  sendMessage,
  shareImage,
} from "../../services/workspaceService";
import { useAuth } from "../../context/useAuth";
import "../professional-shared.css";
import "./workspace.css";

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
  const [booking, setBooking] = useState(null);
  const [myId, setMyId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const chatEnd = useRef(null);

  const loadMessages = useCallback(async () => {
    try {
      const data = await getMessages(bookingId);
      setMessages(data.messages);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load messages.");
    }
  }, [bookingId]);

  useEffect(() => {
    getWorkspace(bookingId)
      .then((data) => {
        setBooking(data.booking);
        setMyId(data.me || null);
        loadMessages();
      })
      .catch((err) => setError(err.response?.data?.message || "Could not open workspace."));
    // check for new messages every 5 seconds
    const timer = setInterval(loadMessages, 5000);
    return () => clearInterval(timer);
  }, [bookingId, loadMessages]);

  // scroll to the newest message
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    try {
      if (file) {
        await shareImage(bookingId, file, text);
        setFile(null);
      } else if (text.trim()) {
        await sendMessage(bookingId, text);
      } else {
        return;
      }
      setText("");
      setError("");
      loadMessages();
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
              Back to messages
            </Link>
          )}
        </div>
      </div>

      <div className="om-chat">
        {messages.length === 0 && (
          <p className="om-sub om-no-messages">No messages yet. Say hello!</p>
        )}
        {messages.map((m) => {
          const mine = myId ? m.sender?._id === myId : m.sender?.role === "customer";
          return (
            <div key={m._id} className={`om-msg ${mine ? "mine" : "theirs"}`}>
              <div className="om-bubble">
                {m.text && <div>{m.text}</div>}
                {m.imageUrl && (
                  <WorkspaceImage bookingId={bookingId} imageUrl={m.imageUrl} />
                )}
              </div>
              <span className="om-meta">
                {m.sender?.name} &middot; {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
          );
        })}
        <div ref={chatEnd} />
      </div>

      <form className="om-composer" onSubmit={handleSend}>
        <label className="om-attach">
          Photo
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files[0] || null)} />
        </label>
        <input type="text" placeholder={file ? "Add a caption (optional)" : "Type a message"} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="om-btn" type="submit" disabled={!text.trim() && !file}>Send</button>
      </form>
      {file && <p className="om-file-name">Selected photo: {file.name}</p>}
      {error && <p className="om-error om-inline-error">{error}</p>}
    </div>
  );
}

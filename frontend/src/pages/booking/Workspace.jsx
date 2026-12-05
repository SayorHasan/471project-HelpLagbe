// frontend/src/pages/booking/Workspace.jsx
// MODULE 2: Service Workspace — chat + image sharing for one confirmed booking
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { getWorkspace, getMessages, sendMessage, shareImage } from "../../services/workspaceService";
import "../omor-modules.css";

const SERVER = "http://localhost:3000";

export default function Workspace() {
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);
  const [myId, setMyId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const chatEnd = useRef(null);

  const loadMessages = async () => {
    try {
      const data = await getMessages(bookingId);
      setMessages(data.messages);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load messages.");
    }
  };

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
  }, [bookingId]);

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

  if (error && !booking) return <div className="om-ws"><div className="om-error">{error}</div></div>;
  if (!booking) return <div className="om-ws"><div className="om-loading">Opening workspace...</div></div>;

  return (
    <div className="om-ws">
      <div className="om-ws-head">
        <div>
          <h2>{booking.jobTitle || "Service workspace"}</h2>
          <p className="om-sub">
            Customer: {booking.customer.name} &middot; Provider: {booking.provider.name}
          </p>
        </div>
        <span className="om-status">{booking.status}</span>
      </div>

      <div className="om-chat">
        {messages.length === 0 && <p className="om-sub" style={{ textAlign: "center" }}>No messages yet. Say hello!</p>}
        {messages.map((m) => {
          const mine = myId ? m.sender?._id === myId : m.sender?.role === "customer";
          return (
            <div key={m._id} className={`om-msg ${mine ? "mine" : "theirs"}`}>
              <div className="om-bubble">
                {m.text && <div>{m.text}</div>}
                {m.imageUrl && (
                  <a href={SERVER + m.imageUrl} target="_blank" rel="noreferrer">
                    <img src={SERVER + m.imageUrl} alt="Shared in workspace" />
                  </a>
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
      {error && <p className="om-error" style={{ marginTop: 10, padding: 12 }}>{error}</p>}
    </div>
  );
}

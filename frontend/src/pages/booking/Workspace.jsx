// frontend/src/pages/booking/Workspace.jsx
// MODULE 2: chat + image sharing for one confirmed booking
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getWorkspace, getMessages, sendMessage, shareImage } from "../../services/workspaceService";

const SERVER = "http://localhost:3000";

export default function Workspace() {
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");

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
      .then((data) => { setBooking(data.booking); loadMessages(); })
      .catch((err) => setError(err.response?.data?.message || "Could not open workspace."));
    // check for new messages every 5 seconds
    const timer = setInterval(loadMessages, 5000);
    return () => clearInterval(timer);
  }, [bookingId]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      await sendMessage(bookingId, text);
      setText("");
      loadMessages();
    } catch (err) {
      setError(err.response?.data?.message || "Could not send message.");
    }
  };

  const handleImage = async () => {
    if (!file) return;
    try {
      await shareImage(bookingId, file, text);
      setFile(null);
      setText("");
      loadMessages();
    } catch (err) {
      setError(err.response?.data?.message || "Could not share image.");
    }
  };

  if (error && !booking) return <div className="container py-4"><div className="alert alert-danger">{error}</div></div>;
  if (!booking) return <div className="container py-4">Loading...</div>;

  return (
    <div className="container py-4" style={{ maxWidth: 800 }}>
      <h2>Workspace: {booking.jobTitle || "Booking"}</h2>
      <p className="text-muted">
        Customer: {booking.customer.name} &middot; Provider: {booking.provider.name} &middot; Status: {booking.status}
      </p>
      {error && <div className="alert alert-warning">{error}</div>}

      <div className="border rounded p-3 mb-3" style={{ height: 400, overflowY: "auto" }}>
        {messages.length === 0 && <p className="text-muted">No messages yet. Say hello!</p>}
        {messages.map((m) => (
          <div key={m._id} className="mb-3">
            <strong>{m.sender?.name}</strong>{" "}
            <small className="text-muted">{new Date(m.createdAt).toLocaleString()}</small>
            {m.text && <div>{m.text}</div>}
            {m.imageUrl && <img src={SERVER + m.imageUrl} alt="shared" className="img-fluid rounded mt-1" style={{ maxHeight: 200 }} />}
          </div>
        ))}
      </div>

      <form className="d-flex gap-2 mb-2" onSubmit={handleSend}>
        <input className="form-control" placeholder="Type a message" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-primary" type="submit">Send</button>
      </form>

      <div className="d-flex gap-2">
        <input className="form-control" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files[0])} />
        <button className="btn btn-outline-secondary" onClick={handleImage} disabled={!file}>Share image</button>
      </div>
    </div>
  );
}

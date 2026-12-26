import { T } from "../../Language";
import { useEffect, useRef, useState } from "react";
import { Check, Clock3, LoaderCircle, X } from "lucide-react";

import { useAuth } from "../../context/useAuth";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import {
  getPendingEarlyStartRequests,
  respondToEarlyStartRequest,
} from "../../services/bookingService";
import "./earlyStartPrompt.css";

const formatScheduledTime = (date) =>
  new Date(date).toLocaleString("en-BD", {
    timeZone: "Asia/Dhaka",
    dateStyle: "medium",
    timeStyle: "short",
  });

function EarlyStartPrompt() {
  const { user } = useAuth();
  const socket = useRealtimeSocket();
  const [bookings, setBookings] = useState([]);
  const [ownerId, setOwnerId] = useState(null);
  const [error, setError] = useState("");
  const [respondingId, setRespondingId] = useState(null);
  const requestVersion = useRef(0);
  const userId = user?.id || user?._id;
  const isCustomer = user?.role === "customer" && Boolean(userId);
  const visibleBookings = ownerId === userId ? bookings : [];
  const booking = visibleBookings[0];

  useEffect(() => {
    if (!isCustomer) return undefined;

    let active = true;
    const version = ++requestVersion.current;
    getPendingEarlyStartRequests()
      .then((data) => {
        if (active && version === requestVersion.current) {
          setBookings(data.bookings || []);
          setOwnerId(userId);
          setError("");
        }
      })
      .catch((loadError) => {
        if (active && version === requestVersion.current) {
          setError(
            loadError.response?.data?.message ||
              "Could not check for early-start requests."
          );
        }
      });

    return () => {
      active = false;
    };
  }, [isCustomer, userId]);

  useEffect(() => {
    if (!socket || !isCustomer) return undefined;

    let active = true;
    const refresh = () => {
      const version = ++requestVersion.current;
      getPendingEarlyStartRequests()
        .then((data) => {
          if (active && version === requestVersion.current) {
            setBookings(data.bookings || []);
            setOwnerId(userId);
            setError("");
          }
        })
        .catch((loadError) => {
          if (active && version === requestVersion.current) {
            setError(
              loadError.response?.data?.message ||
                "Could not check for early-start requests."
            );
          }
        });
    };

    socket.on("connect", refresh);
    socket.on("booking:early-start-requested", refresh);
    socket.on("booking:early-start-resolved", refresh);

    return () => {
      active = false;
      socket.off("connect", refresh);
      socket.off("booking:early-start-requested", refresh);
      socket.off("booking:early-start-resolved", refresh);
    };
  }, [isCustomer, socket, userId]);

  useEffect(() => {
    if (!booking) return undefined;

    const timeout = window.setTimeout(() => {
      setBookings((current) =>
        current.filter((item) => item._id !== booking._id)
      );
    }, Math.max(0, new Date(booking.startTime).getTime() - Date.now()));

    return () => window.clearTimeout(timeout);
  }, [booking]);

  const handleDecision = async (decision) => {
    if (!booking) return;

    try {
      requestVersion.current += 1;
      setRespondingId(booking._id);
      setError("");
      await respondToEarlyStartRequest(booking._id, decision);
      setBookings((current) =>
        current.filter((item) => item._id !== booking._id)
      );
    } catch (decisionError) {
      setError(
        decisionError.response?.data?.message ||
          "Could not save your decision. Please try again."
      );
    } finally {
      setRespondingId(null);
    }
  };

  if (!isCustomer) return null;
  if (!booking) {
    return error ? (
      <div className="early-start-load-error" role="alert">
        {error}
      </div>
    ) : null;
  }

  const isResponding = respondingId === booking._id;

  return (
    <div className="early-start-overlay">
      <section
        className="early-start-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="early-start-title"
      >
        <div className="early-start-icon" aria-hidden="true">
          <Clock3 size={22} />
        </div>
        <h2 id="early-start-title"><T>Early start request</T></h2>
        <p>
          {booking.provider?.name || "Your provider"} is ready to start{" "}
          <strong>{booking.jobTitle || booking.request?.title || "the job"}</strong>{" "}
          before the scheduled time.
        </p>
        <p>After approval, open Booking Details to generate the start code.</p>
        <p className="early-start-schedule">
          Scheduled for {formatScheduledTime(booking.startTime)}
        </p>
        {error && (
          <p className="early-start-error" role="alert">
            {error}
          </p>
        )}
        <div className="early-start-actions">
          <button
            type="button"
            className="early-start-decline"
            onClick={() => handleDecision("decline")}
            disabled={isResponding}
          >
            {isResponding ? <LoaderCircle size={16} /> : <X size={16} />}
            <T>Decline</T>
          </button>
          <button
            type="button"
            className="early-start-approve"
            onClick={() => handleDecision("approve")}
            disabled={isResponding}
          >
            {isResponding ? <LoaderCircle size={16} /> : <Check size={16} />}
            <T>Approve early start</T>
          </button>
        </div>
      </section>
    </div>
  );
}

export default EarlyStartPrompt;

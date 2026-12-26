import { T } from "../../Language";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { getBookingById } from "../../services/bookingService";
import { useAuth } from "../../context/useAuth";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import PaymentCard from "./PaymentCard";
import "./bookingDetails.css";

export default function BookingPayment() {
  const { bookingId } = useParams();
  const { user } = useAuth();
  const socket = useRealtimeSocket();
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const backLink = `/${user.role}/bookings/${bookingId}`;
  const current = String(booking?._id) === bookingId ? booking : null;

  useEffect(() => {
    let active = true;
    getBookingById(bookingId)
      .then((data) => {
        if (active) {
          setBooking(data.booking);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || "Unable to load payment.");
      });
    return () => { active = false; };
  }, [bookingId, revision]);

  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => setRevision((value) => value + 1);
    const onUpdate = (payload) => {
      if (payload?.bookingId === bookingId) refresh();
    };
    socket.on("booking:updated", onUpdate);
    socket.on("connect", refresh);
    return () => {
      socket.off("booking:updated", onUpdate);
      socket.off("connect", refresh);
    };
  }, [socket, bookingId]);

  const updatePayment = useCallback((payment) => {
    setBooking((previous) => previous?._id === bookingId ? { ...previous, ...payment } : previous);
  }, [bookingId]);

  return (
    <main className="bd-page booking-payment-page">
      <Link to={backLink} className="bd-back"><ArrowLeft size={16} /> <T>Booking details</T></Link>
      {error ? <p className="bd-message bd-error" role="alert">{error}</p> : !current ? (
        <p className="bd-message" role="status">Loading payment…</p>
      ) : (
        <>
          <header className="booking-payment-heading">
            {current.status === "completed" && <span className="booking-payment-completed"><CheckCircle2 size={18} /> Service completed</span>}
            <h1>{current.paymentStatus === "paid" ? "Payment complete" : user.role === "provider" ? "Service payment" : "Complete your payment"}</h1>
            <p>{current.jobTitle || current.request?.title || current.request?.category || "Service booking"}</p>
            <p>{user.role === "customer" ? current.provider?.name : current.customer?.name}</p>
          </header>
          <PaymentCard key={current._id} booking={current}
            isCustomer={user.role === "customer"}
            isProvider={user.role === "provider"}
            onPaymentChange={updatePayment} focused />
        </>
      )}
    </main>
  );
}

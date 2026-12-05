import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, MessageCircle } from "lucide-react";
 
import { getBookingById } from "../../services/bookingService";
import { useAuth } from "../../context/AuthContext";
import "./bookingDetails.css";
 
const statusLabels = {
  confirmed: "Confirmed",
  "in-progress": "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};
 
const formatDateTime = (date) => {
  if (!date) return "Not set";
 
  return new Date(date).toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};
 
const formatPrice = (price) => `৳${Number(price).toLocaleString("en-BD")}`;
 
function BookingDetails() {
  const { bookingId } = useParams();
  const { user } = useAuth();
 
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
 
  const backLink =
    user?.role === "provider" ? "/provider/bookings" : "/customer/bookings";
 
  useEffect(() => {
    getBookingById(bookingId)
      .then((data) => setBooking(data.booking))
      .catch((error) => {
        setError(
          error.response?.data?.message || "Unable to load this booking."
        );
      })
      .finally(() => setLoading(false));
  }, [bookingId]);
 
  if (loading) {
    return <p className="bd-message">Loading booking...</p>;
  }
 
  if (error) {
    return (
      <div className="bd-page">
        <p className="bd-message bd-error">{error}</p>
        <Link to={backLink} className="bd-back">
          <ArrowLeft size={15} /> Back to bookings
        </Link>
      </div>
    );
  }
 
  const request = booking.request || {};
  const quotation = booking.quotation || {};
 
  const jobTitle = booking.jobTitle || request.title || request.category;
  const jobCategory = booking.jobCategory || request.category;
  const jobDescription = booking.jobDescription || request.description;
  const serviceAddress = booking.serviceAddress || request.address;
  const serviceArea = booking.serviceArea || request.area;
 
  return (
    <div className="bd-page">
      <Link to={backLink} className="bd-back">
        <ArrowLeft size={15} /> Back to bookings
      </Link>
 
      <div className="bd-header">
        <div>
          <span className="bd-category">{jobCategory}</span>
          <h1>{jobTitle}</h1>
          <small>Booking ID: {booking._id}</small>
        </div>
 
        <div className="bd-header-actions">
          <span className={`bd-status bd-status-${booking.status}`}>
            {statusLabels[booking.status] || booking.status}
          </span>
          {["confirmed", "in-progress"].includes(booking.status) && (
            <Link to={`/workspace/${booking._id}`} className="bd-workspace-button">
              <MessageCircle size={15} /> Open Workspace
            </Link>
          )}
        </div>
      </div>
 
      <section className="bd-section">
        <h2>Job Description</h2>
        <p>{jobDescription || "No description provided."}</p>
      </section>
 
      <section className="bd-section bd-grid">
        <div>
          <span>Agreed Price</span>
          <strong>{formatPrice(booking.agreedPrice)}</strong>
        </div>
        <div>
          <span>Start</span>
          <strong>{formatDateTime(booking.startTime)}</strong>
        </div>
        <div>
          <span>End</span>
          <strong>{formatDateTime(booking.endTime)}</strong>
        </div>
        <div>
          <span>Address</span>
          <strong>
            {serviceAddress || "Not provided"}
            {serviceArea ? `, ${serviceArea}` : ""}
          </strong>
        </div>
      </section>
 
      <section className="bd-section bd-grid">
        <div>
          <span>Customer</span>
          <strong>{booking.customer?.name}</strong>
          <p>{booking.customer?.phone || "No phone"}</p>
          <p>{booking.customer?.email}</p>
        </div>
        <div>
          <span>Professional</span>
          <strong>{booking.provider?.name}</strong>
          <p>{booking.provider?.phone || "No phone"}</p>
          <p>{booking.provider?.email}</p>
        </div>
      </section>
 
      {quotation.proposal && (
        <section className="bd-section">
          <h2>Professional's Quotation Notes</h2>
          <p>{quotation.proposal}</p>
        </section>
      )}
 
      {booking.status === "cancelled" && (
        <section className="bd-section bd-cancelled">
          <h2>Cancellation</h2>
          <p>Reason: {booking.cancellationReason || "Not provided"}</p>
          <p>
            Cancelled by: {booking.cancelledBy?.name || "Unknown"} on{" "}
            {formatDateTime(booking.cancelledAt)}
          </p>
        </section>
      )}
    </div>
  );
}
 
export default BookingDetails;
 
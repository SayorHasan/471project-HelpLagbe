import { T } from "../../Language";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Clock3, LoaderCircle, Star, X } from "lucide-react";

import { useAuth } from "../../context/useAuth";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import {
  acceptQuotation,
  declineQuotation,
  getRequestQuotations,
} from "../../services/quotationService";
import QuotationDeclineForm from "./QuotationDeclineForm";
import "./liveBidPopup.css";

const formatPrice = (price) => `৳${Number(price).toLocaleString("en-BD")}`;

const formatDuration = (minutes) => {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
};

function LiveBidPopup() {
  const { user } = useAuth();
  const socket = useRealtimeSocket();
  const navigate = useNavigate();
  const [bids, setBids] = useState([]);
  const [acceptingId, setAcceptingId] = useState(null);
  const [decliningId, setDecliningId] = useState(null);
  const [declineFormId, setDeclineFormId] = useState(null);
  const [error, setError] = useState("");
  const isCustomer = user?.role === "customer";

  useEffect(() => {
    if (!socket || !isCustomer) return undefined;

    const handleQuotationUpdate = async (payload) => {
      if (payload?.action !== "created") return;

      try {
        const data = await getRequestQuotations(payload.requestId);
        const newQuotation = (data.quotations || []).find(
          (quotation) => quotation._id === payload.quotationId
        );
        if (!newQuotation || newQuotation.status !== "pending") return;

        setBids((current) => {
          const alreadyShown = current.some(
            (bid) => bid.quotation._id === newQuotation._id
          );
          if (alreadyShown) return current;
          return [{ requestId: payload.requestId, quotation: newQuotation }, ...current];
        });
      } catch {
        setError("A new offer arrived, but it could not be loaded.");
      }
    };

    socket.on("quotation:updated", handleQuotationUpdate);
    return () => socket.off("quotation:updated", handleQuotationUpdate);
  }, [isCustomer, socket]);

  const declineBid = async (quotationId, reason) => {
    try {
      setDecliningId(quotationId);
      setError("");
      await declineQuotation(quotationId, reason);
      setBids((current) => current.filter((bid) => bid.quotation._id !== quotationId));
      setDeclineFormId(null);
      return true;
    } catch (declineError) {
      setError(
        declineError.response?.data?.message ||
          "Unable to decline this offer. Please try again."
      );
      throw declineError;
    } finally {
      setDecliningId(null);
    }
  };

  const acceptBid = async (bid) => {
    const providerName = bid.quotation.provider?.name || "this professional";
    const confirmed = window.confirm(
      `Hire ${providerName} for ${formatPrice(bid.quotation.price)}? This will create a booking.`
    );
    if (!confirmed) return;

    try {
      setAcceptingId(bid.quotation._id);
      setError("");
      await acceptQuotation(bid.quotation._id, bid.requestId);
      setBids((current) => current.filter((item) => item.requestId !== bid.requestId));
      navigate("/customer/bookings");
    } catch (acceptError) {
      setError(
        acceptError.response?.data?.message ||
          "Unable to accept this offer. Please try again."
      );
    } finally {
      setAcceptingId(null);
    }
  };

  const viewAllOffers = () => {
    const requestId = bids[0]?.requestId;
    setBids([]);
    setError("");
    if (requestId) navigate(`/customer/requests/${requestId}/quotations`);
  };

  const closePopup = () => {
    setBids([]);
    setError("");
  };

  if (!isCustomer || bids.length === 0) return null;

  return (
    <div className="live-bid-overlay" role="dialog" aria-modal="true" aria-label="New offers">
      <div className="live-bid-panel">
        <div className="live-bid-header">
          <div>
            <h2><T>New offers</T></h2>
            <p>{bids.length} <T>professional</T>{bids.length > 1 ? "s" : ""} sent you a price</p>
          </div>
          <button type="button" className="live-bid-close" onClick={closePopup} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {error && <p className="live-bid-error" role="alert">{error}</p>}

        <div className="live-bid-list">
          {bids.map((bid) => {
            const { quotation } = bid;
            const rating = quotation.providerRating || {};
            const isAccepting = acceptingId === quotation._id;

            return (
              <div className="live-bid-card" key={quotation._id}>
                <div className="live-bid-top">
                  <div className="live-bid-avatar">
                    {quotation.provider?.name?.charAt(0).toUpperCase() || "?"}
                  </div>
                  <div className="live-bid-info">
                    <strong>{quotation.provider?.name || "Professional"}</strong>
                    <span className="live-bid-rating">
                      <Star size={13} fill="currentColor" />
                      {rating.reviewCount > 0
                        ? `${rating.averageRating.toFixed(1)} (${rating.reviewCount})`
                        : "No reviews yet"}
                    </span>
                    <span className="live-bid-duration">
                      <Clock3 size={13} />
                      {formatDuration(quotation.estimatedDurationMinutes)}
                    </span>
                  </div>
                  <div className="live-bid-price">{formatPrice(quotation.price)}</div>
                </div>

                {quotation.availability && !quotation.availability.available && (
                  <p className="live-bid-warning">
                    {quotation.availability.message || "Not available at your requested time."}
                  </p>
                )}

                <div className="live-bid-actions">
                  <button
                    type="button"
                    className="live-bid-decline"
                    onClick={() => setDeclineFormId(quotation._id)}
                    disabled={Boolean(acceptingId || decliningId)}
                  >
                    <T>Decline</T>
                  </button>
                  <button
                    type="button"
                    className="live-bid-accept"
                    onClick={() => acceptBid(bid)}
                    disabled={Boolean(acceptingId || decliningId || declineFormId)}
                  >
                    {isAccepting ? <LoaderCircle size={18} className="live-bid-spin" /> : "Accept"}
                  </button>
                </div>
                {declineFormId === quotation._id && (
                  <QuotationDeclineForm
                    submitting={decliningId === quotation._id}
                    onCancel={() => setDeclineFormId(null)}
                    onSubmit={(reason) => declineBid(quotation._id, reason)}
                  />
                )}
              </div>
            );
          })}
        </div>

        <button type="button" className="live-bid-view-all" onClick={viewAllOffers}>
          <T>Compare all offers</T>
        </button>
      </div>
    </div>
  );
}

export default LiveBidPopup;

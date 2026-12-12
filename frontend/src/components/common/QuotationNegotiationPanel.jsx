import { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { canUserRespondToQuotation } from "../../utils/quotationOffers";
import "./quotationNegotiation.css";

const idOf = (value) => String(value?._id || value || "");

const formatPrice = (price) => `৳${Number(price).toLocaleString("en-BD")}`;

function QuotationNegotiationPanel({
  quotation,
  user,
  onCounterOffer,
  onAccept,
  accepting = false,
  acceptDisabled = false,
}) {
  const [price, setPrice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const offers = quotation.offers?.length
    ? quotation.offers
    : [
        {
          proposedBy: quotation.provider,
          price: quotation.price,
          createdAt: quotation.createdAt,
        },
      ];
  const canRespond = canUserRespondToQuotation(quotation, user);
  const latestOffer = offers.at(-1);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const proposedPrice = Number(price);
    if (!Number.isFinite(proposedPrice) || proposedPrice < 1) {
      setError("Enter a valid offer of at least ৳1.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      await onCounterOffer(proposedPrice);
      setPrice("");
    } catch (submitError) {
      setError(
        submitError.response?.data?.message ||
          "Unable to submit your counteroffer."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="quotation-negotiation" aria-label="Price negotiation">
      <h4>Offer history</h4>
      <ol className="quotation-offer-history">
        {offers.map((offer, index) => {
          const sender = offer.proposedBy;
          const senderId = idOf(sender);
          const currentUserId = idOf(user?.id || user?._id);
          const senderName =
            senderId === currentUserId
              ? "You"
              : sender?.name ||
                (sender?.role === "customer" ? "Customer" : "Provider");

          return (
            <li key={offer._id || `${senderId}-${offer.createdAt}-${index}`}>
              <span>
                <strong>{senderName}</strong>
                {offer.createdAt && (
                  <time dateTime={new Date(offer.createdAt).toISOString()}>
                    {new Date(offer.createdAt).toLocaleString("en-GB", {
                      timeZone: "Asia/Dhaka",
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </time>
                )}
              </span>
              <strong>{formatPrice(offer.price)}</strong>
            </li>
          );
        })}
      </ol>

      {quotation.status === "pending" && canRespond ? (
        <div className="quotation-negotiation-actions">
          <form onSubmit={handleSubmit}>
            <label htmlFor={`counteroffer-${quotation._id}`}>
              Your counteroffer
            </label>
            <div className="quotation-counteroffer-controls">
              <input
                id={`counteroffer-${quotation._id}`}
                type="number"
                min="1"
                step="0.01"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="Amount in ৳"
                required
              />
              <button type="submit" disabled={submitting || accepting}>
                <Send size={15} />
                {submitting ? "Sending..." : "Counter"}
              </button>
            </div>
          </form>

          <button
            type="button"
            className="quotation-accept-offer"
            onClick={onAccept}
            disabled={accepting || acceptDisabled}
          >
            <CheckCircle2 size={16} />
            {accepting
              ? "Hiring..."
              : `Hire for ${formatPrice(latestOffer.price)}`}
          </button>
        </div>
      ) : quotation.status === "pending" ? (
        <p className="quotation-waiting-response">
          Waiting for the other participant to respond to your offer.
        </p>
      ) : (
        <p className="quotation-waiting-response">
          This quotation is no longer open for negotiation.
        </p>
      )}

      {error && <p className="quotation-negotiation-error">{error}</p>}
    </section>
  );
}

export default QuotationNegotiationPanel;

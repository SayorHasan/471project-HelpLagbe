import { T } from "../../Language";
import { useEffect, useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { canUserRespondToQuotation } from "../../utils/quotationOffers";
import QuotationDeclineForm from "./QuotationDeclineForm";
import "./quotationNegotiation.css";

const idOf = (value) => String(value?._id || value || "");

const formatPrice = (price) => `৳${Number(price).toLocaleString("en-BD")}`;

function QuotationNegotiationPanel({
  quotation,
  user,
  onCounterOffer,
  onAccept,
  onDecline,
  accepting = false,
  acceptDisabled = false,
  declining = false,
  autoFocusRevision = false,
}) {
  const [price, setPrice] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showDeclineForm, setShowDeclineForm] = useState(false);
  const [currentTime, setCurrentTime] = useState(Number.POSITIVE_INFINITY);

  useEffect(() => {
    const updateTime = () => setCurrentTime(Date.now());
    const initialTimer = setTimeout(updateTime, 0);
    const interval = setInterval(updateTime, 60_000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, []);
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
  const isRevisionStatus = ["counter_declined", "terms_updated"].includes(
    quotation.status
  );
  const requestOpen =
    quotation.request?.status === "active" &&
    !["completed", "cancelled"].includes(quotation.request?.progressStatus) &&
    new Date(quotation.request?.preferredStart).getTime() > currentTime;
  const maxRevisions = 3;
  const remainingRevisions = Math.max(
    0,
    maxRevisions - Number(quotation.revisionCount || 0)
  );
  const canRevise =
    user?.role === "provider" &&
    isRevisionStatus &&
    requestOpen &&
    remainingRevisions > 0;
  const canMakeOffer =
    (quotation.status === "pending" && canRespond) || canRevise;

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
      await onCounterOffer(proposedPrice, message.trim());
      setPrice("");
      setMessage("");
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
      <h4><T>Offer history</T></h4>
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
              <span className="quotation-offer-history-details">
                <strong>{formatPrice(offer.price)}</strong>
                {offer.message && <small>{offer.message}</small>}
              </span>
            </li>
          );
        })}
      </ol>

      {quotation.declineReason && (
        <p className="quotation-decline-reason">
          Latest decline reason: {quotation.declineReason}
        </p>
      )}

      {quotation.status === "terms_updated" && (
        <p className="quotation-waiting-response">
          The customer changed request details. Review them before submitting an updated offer.
        </p>
      )}

      {canMakeOffer ? (
        <div className="quotation-negotiation-actions">
          <form onSubmit={handleSubmit}>
            <label htmlFor={`counteroffer-${quotation._id}`}>
              {canRevise ? "Revised counter-offer" : "Your counteroffer"}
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
                autoFocus={autoFocusRevision && canRevise}
              />
              <button type="submit" disabled={submitting || accepting}>
                <Send size={15} />
                {submitting
                  ? "Sending..."
                  : canRevise
                    ? "Submit revision"
                    : "Counter"}
              </button>
            </div>
            <label htmlFor={`offer-message-${quotation._id}`}>
              <T>Message or updated terms (optional)</T>
            </label>
            <textarea
              id={`offer-message-${quotation._id}`}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={1500}
              rows={2}
              disabled={submitting || accepting}
            />
            {canRevise && (
              <small>
                {remainingRevisions} of {maxRevisions} revised offers remaining.
              </small>
            )}
          </form>

          {quotation.status === "pending" && (
            <button
              type="button"
              className="quotation-accept-offer"
              onClick={onAccept}
              disabled={accepting || acceptDisabled || showDeclineForm}
            >
              <CheckCircle2 size={16} />
              {user?.role === "provider"
                ? accepting
                  ? "Accepting..."
                  : `Accept ${formatPrice(latestOffer.price)}`
                : accepting
                  ? "Hiring..."
                  : `Hire for ${formatPrice(latestOffer.price)}`}
            </button>
          )}
        </div>
      ) : quotation.status === "pending" ? (
        <p className="quotation-waiting-response">
          Waiting for the other participant to respond to your offer.
        </p>
      ) : isRevisionStatus && user?.role === "provider" ? (
        <p className="quotation-waiting-response">
          {!requestOpen
            ? "This request is no longer open for revised offers."
            : "No revised offer attempts remain."}
        </p>
      ) : (
        <p className="quotation-waiting-response">
          This quotation is no longer open for negotiation.
        </p>
      )}

      {user?.role === "customer" &&
        typeof onDecline === "function" &&
        quotation.status === "pending" &&
        canRespond &&
        (showDeclineForm ? (
          <QuotationDeclineForm
            submitting={declining}
            onCancel={() => setShowDeclineForm(false)}
            onSubmit={async (reason) => {
              await onDecline(reason);
              setShowDeclineForm(false);
            }}
          />
        ) : (
          <button
            type="button"
            className="quotation-decline-trigger"
            onClick={() => setShowDeclineForm(true)}
            disabled={declining || accepting}
          >
            <T>Decline offer</T>
          </button>
        ))}

      {error && <p className="quotation-negotiation-error">{error}</p>}
    </section>
  );
}

export default QuotationNegotiationPanel;

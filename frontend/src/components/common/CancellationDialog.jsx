import { T } from "../../Language";
import { useEffect, useState } from "react";
import { AlertCircle, LoaderCircle, X } from "lucide-react";
import "./cancellationDialog.css";

const reasonsByRole = {
  customer: [
    "I no longer need this service",
    "I found another professional",
    "The schedule no longer works",
    "The price or scope changed",
    "Other",
  ],
  provider: [
    "I have a schedule conflict",
    "An emergency came up",
    "The service is outside my coverage",
    "The service scope changed",
    "Other",
  ],
};

function CancellationDialog({
  role,
  isBooking = true,
  subject,
  onClose,
  onConfirm,
}) {
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !submitting) onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, submitting]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!reason) {
      setError("Choose a reason so the other person understands.");
      return;
    }

    if (reason === "Other" && !details.trim()) {
      setError("Please briefly explain why you need to cancel.");
      return;
    }

    const cancellationReason = [reason, details.trim()]
      .filter(Boolean)
      .join(": ");
    if (cancellationReason.length > 500) {
      setError("Your cancellation reason must be 500 characters or fewer.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await onConfirm(cancellationReason);
    } catch (submitError) {
      setError(
        submitError.response?.data?.message ||
          "Unable to cancel right now. Please try again."
      );
      setSubmitting(false);
    }
  };

  return (
    <div
      className="cancellation-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <section
        className="cancellation-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancellation-dialog-title"
      >
        <button
          type="button"
          className="cancellation-dialog-close"
          onClick={onClose}
          disabled={submitting}
          aria-label="Close cancellation dialog"
        >
          <X size={19} />
        </button>

        <span className="cancellation-dialog-eyebrow">CANCELLATION</span>
        <h2 id="cancellation-dialog-title"><T>Cancel</T> {subject}?</h2>
        {isBooking && <div className="cancellation-dialog-description">
          <strong><T>Cancellation fee</T> · ৳0</strong>
          <p><T>Cancel before completion, including while work is in progress. Both parties will see the reason.</T></p>
        </div>}
        <p className="cancellation-dialog-description">
          This will cancel immediately and notify the other person. Your
          reason will be recorded with the cancellation.
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="cancellation-reason"><T>Reason</T></label>
          <select
            id="cancellation-reason"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setError("");
            }}
            required
            autoFocus
          >
            <option value="">Select a reason</option>
            {reasonsByRole[role].map((option) => (
              <option value={option} key={option}>
                {option}
              </option>
            ))}
          </select>

          <label htmlFor="cancellation-details">
            <T>Additional details</T> <span>(optional)</span>
          </label>
          <textarea
            id="cancellation-details"
            value={details}
            onChange={(event) => {
              setDetails(event.target.value);
              setError("");
            }}
            maxLength={500}
            rows={3}
            placeholder="Add context for the other person"
          />
          <small className="cancellation-character-count">
            {details.length}/500
          </small>

          {error && (
            <p className="cancellation-dialog-error" role="alert">
              <AlertCircle size={16} />
              {error}
            </p>
          )}

          <div className="cancellation-dialog-actions">
            <button
              type="button"
              className="cancellation-dialog-keep"
              onClick={onClose}
              disabled={submitting}
            >
              <T>Keep</T> {subject}
            </button>
            <button
              type="submit"
              className="cancellation-dialog-confirm"
              disabled={submitting}
            >
              {submitting && <LoaderCircle size={16} />}
              {submitting ? "Cancelling..." : "Confirm cancellation"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default CancellationDialog;

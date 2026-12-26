import { T } from "../../Language";
import { useState } from "react";
import "./quotationNegotiation.css";

const reasons = [
  "Price too high",
  "Schedule mismatch",
  "Found another provider",
];

function QuotationDeclineForm({
  onSubmit,
  onCancel,
  submitting = false,
}) {
  const [selectedReason, setSelectedReason] = useState(reasons[0]);
  const [customReason, setCustomReason] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    const reason =
      selectedReason === "Other"
        ? customReason.trim()
        : selectedReason;
    if (!reason) {
      setError("Enter a reason before declining this offer.");
      return;
    }

    try {
      setError("");
      await onSubmit(reason);
    } catch (submitError) {
      setError(
        submitError.response?.data?.message ||
          "Unable to decline this offer. Please try again."
      );
    }
  };

  return (
    <form className="quotation-decline-form" onSubmit={handleSubmit}>
      <label>
        <T>Reason for declining</T>
        <select
          value={selectedReason}
          onChange={(event) => setSelectedReason(event.target.value)}
          disabled={submitting}
        >
          {reasons.map((reason) => (
            <option key={reason} value={reason}>
              {reason}
            </option>
          ))}
          <option value="Other">Other (write your own)</option>
        </select>
      </label>
      {selectedReason === "Other" && (
        <label>
          <T>Your reason</T>
          <textarea
            value={customReason}
            onChange={(event) => setCustomReason(event.target.value)}
            maxLength={500}
            rows={3}
            required
            disabled={submitting}
          />
        </label>
      )}
      {error && <p className="quotation-negotiation-error" role="alert">{error}</p>}
      <div className="quotation-decline-actions">
        <button type="button" onClick={onCancel} disabled={submitting}>
          <T>Keep offer</T>
        </button>
        <button type="submit" disabled={submitting}>
          {submitting ? "Declining..." : "Confirm decline"}
        </button>
      </div>
    </form>
  );
}

export default QuotationDeclineForm;

import { T } from "../../Language";
import { useState } from "react";
import "./reason-dialog.css";

function ReasonDialog({
  title,
  description,
  reasonCodes = [],
  reasonLabels = {},
  roleOptions = [],
  initialRole = "",
  submitLabel = "Submit",
  saving = false,
  onCancel,
  onSubmit,
}) {
  const [reasonCode, setReasonCode] = useState(reasonCodes[0] || "");
  const [reason, setReason] = useState("");
  const [role, setRole] = useState(initialRole);

  const handleSubmit = (event) => {
    event.preventDefault();
    onSubmit({ reasonCode, reason: reason.trim(), role });
  };

  return (
    <div className="admin-reason-backdrop">
      <form
        className="admin-reason-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-reason-title"
        onSubmit={handleSubmit}
      >
        <h2 id="admin-reason-title">{title}</h2>
        <p>{description}</p>
        {roleOptions.length > 0 && (
          <label>
            <T>New role</T>
            <select value={role} onChange={(event) => setRole(event.target.value)}>
              {roleOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {reasonCodes.length > 0 && (
          <label>
            <T>Reason category</T>
            <select
              value={reasonCode}
              onChange={(event) => setReasonCode(event.target.value)}
            >
              {reasonCodes.map((code) => (
                <option key={code} value={code}>
                  {reasonLabels[code] || code}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          <T>Reason details</T>
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={1000}
            rows={4}
            required
          />
        </label>
        <div className="admin-reason-actions">
          <button type="button" onClick={onCancel} disabled={saving}>
            <T>Cancel</T>
          </button>
          <button type="submit" disabled={saving || !reason.trim()}>
            {saving ? "Saving…" : submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

export default ReasonDialog;

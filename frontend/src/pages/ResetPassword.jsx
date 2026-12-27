import { AccountHeader, PasswordInput } from "./AuthControls";
import { T } from "../Language";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { resetPassword } from "../services/authService";
import "./auth.css";

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const token = searchParams.get("token") || "";

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!token) {
      setError("This password reset link is invalid or expired.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await resetPassword(token, password);
      setMessage(response.message);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || "Unable to reset the password."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <main className="auth-shell auth-single-column">
        <section className="auth-panel">
          <div className="auth-card">
            <AccountHeader />
            <div className="auth-heading">
              <span className="auth-eyebrow"><T>ACCOUNT RECOVERY</T></span>
              <h2><T>Choose a new password</T></h2>
              <p><T>Use a password between 8 and 128 characters.</T></p>
            </div>
            <form onSubmit={handleSubmit} className="auth-form">
              <div className="auth-field">
                <label htmlFor="new-password"><T>New password</T></label>
                <PasswordInput
                  id="new-password"
                  className="auth-plain-input"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </div>
              <div className="auth-field">
                <label htmlFor="confirm-new-password"><T>Confirm password</T></label>
                <PasswordInput
                  id="confirm-new-password"
                  className="auth-plain-input"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                />
              </div>
              {message && <p className="auth-success" role="status">{message}</p>}
              {error && <p className="auth-error" role="alert">{error}</p>}
              {!message && (
                <button
                  type="submit"
                  className="auth-submit"
                  disabled={submitting}
                >
                  <T>{submitting ? "Updating..." : "Update password"}</T>
                </button>
              )}
            </form>
            <p className="auth-switch"><Link to="/login"><T>Back to login</T></Link></p>
          </div>
        </section>
      </main>
    </div>
  );
}

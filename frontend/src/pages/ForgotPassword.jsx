import { AccountHeader } from "./AuthControls";
import { T } from "../Language";
import { useState } from "react";
import { Link } from "react-router-dom";
import { forgotPassword } from "../services/authService";
import "./auth.css";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const response = await forgotPassword(email);
      setMessage(response.message);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to process the password reset request."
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
              <h2><T>Reset your password</T></h2>
              <p><T>We’ll email a one-time reset link if the account exists.</T></p>
            </div>
            <form onSubmit={handleSubmit} className="auth-form">
              <div className="auth-field">
                <label htmlFor="recovery-email"><T>Email address</T></label>
                <input
                  id="recovery-email"
                  className="auth-plain-input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
              {message && <p className="auth-success" role="status">{message}</p>}
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button
                type="submit"
                className="auth-submit"
                disabled={submitting}
              >
                <T>{submitting ? "Sending..." : "Send reset link"}</T>
              </button>
            </form>
            <p className="auth-switch"><Link to="/login"><T>Back to login</T></Link></p>
          </div>
        </section>
      </main>
    </div>
  );
}

import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { resendVerification, verifyEmail } from "../services/authService";
import "./auth.css";

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const [token] = useState(searchParams.get("token") || "");
  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [verified, setVerified] = useState(false);

  const handleVerify = async () => {
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const response = await verifyEmail(token);
      setMessage(response.message);
      setVerified(true);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || "Email verification failed."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const response = await resendVerification(email);
      setMessage(response.message);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to request a verification email."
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
            <div className="auth-heading">
              <span className="auth-eyebrow">ACCOUNT SECURITY</span>
              <h2>Verify your email</h2>
              <p>Verify your email address before signing in.</p>
            </div>

            {token && !verified && (
              <button
                type="button"
                className="auth-submit"
                onClick={handleVerify}
                disabled={submitting}
              >
                {submitting ? "Verifying..." : "Verify email"}
              </button>
            )}

            {!verified && (
              <form onSubmit={handleResend} className="auth-form">
                <div className="auth-field">
                  <label htmlFor="verification-email">Email address</label>
                  <input
                    id="verification-email"
                    className="auth-plain-input"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="auth-submit"
                  disabled={submitting}
                >
                  {submitting ? "Sending..." : "Resend verification email"}
                </button>
              </form>
            )}

            {message && <p className="auth-success" role="status">{message}</p>}
            {error && <p className="auth-error" role="alert">{error}</p>}
            {(verified || message) && (
              <p className="auth-switch">
                <Link to="/login">Continue to login</Link>
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

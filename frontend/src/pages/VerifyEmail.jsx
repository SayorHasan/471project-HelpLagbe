import { AccountHeader } from "./AuthControls";
import { T } from "../Language";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { resendVerification, verifyEmail } from "../services/authService";
import "./auth.css";

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [verified, setVerified] = useState(false);
  const attemptedToken = useRef("");
  const verificationInFlight = useRef(false);

  const handleVerify = useCallback(async () => {
    if (!token || verificationInFlight.current) return;
    verificationInFlight.current = true;
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const response = await verifyEmail(token);
      setMessage(response.message);
      setVerified(true);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          requestError.message ||
          "Email verification failed."
      );
    } finally {
      setSubmitting(false);
      verificationInFlight.current = false;
    }
  }, [token]);

  useEffect(() => {
    if (!token || attemptedToken.current === token) return;
    attemptedToken.current = token;
    void handleVerify();
  }, [handleVerify, token]);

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
          requestError.message ||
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
            <AccountHeader />
            <div className="auth-heading">
              <span className="auth-eyebrow"><T>ACCOUNT SECURITY</T></span>
              <h2><T>Verify your email</T></h2>
              <p><T>Verify your email address before signing in.</T></p>
            </div>

            {token && !verified && (
              <button
                type="button"
                className="auth-submit"
                onClick={handleVerify}
                disabled={submitting}
              >
                <T>{submitting ? "Verifying..." : "Verify email"}</T>
              </button>
            )}

            {!verified && (
              <form onSubmit={handleResend} className="auth-form">
                <div className="auth-field">
                  <label htmlFor="verification-email"><T>Email address</T></label>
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
                  <T>{submitting ? "Sending..." : "Resend verification email"}</T>
                </button>
              </form>
            )}

            {message && <p className="auth-success" role="status">{message}</p>}
            {error && <p className="auth-error" role="alert">{error}</p>}
            {(verified || message) && (
              <p className="auth-switch">
                <Link to="/login"><T>Continue to login</T></Link>
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

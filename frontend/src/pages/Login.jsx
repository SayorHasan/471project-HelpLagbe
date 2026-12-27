import api from "../services/api";
import { T, LanguageSwitch } from "../Language";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/useAuth";
import "./auth.css";

function Login() {
  const { login, resendVerification, getAuthErrorMessage } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [appeal, setAppeal] = useState(null);
  const [appealStatus, setAppealStatus] = useState("");
  const sendAppeal = async () => {
    setSubmitting(true);
    try {
      const { data } = await api.post("/operations/appeal", { email, password, message:appeal });
      setAppealStatus(data.message);
      setAppeal(null);
    } catch (e) { setAppealStatus(e.response?.data?.message || "Check your email and password."); }
    finally { setSubmitting(false); }
  };
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const [resendingVerification, setResendingVerification] = useState(false);
  const [resendMessage, setResendMessage] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setUnverifiedEmail("");
    setResendMessage("");
    setSubmitting(true);

    try {
      const data = await login({ email, password });
      const dashboardPaths = {
        customer: "/customer/dashboard",
        provider: "/provider/dashboard",
        admin: "/admin/dashboard",
      };
      navigate(dashboardPaths[data.user.role] || "/");
    } catch (loginError) {
      setAppeal(loginError.response?.data?.code === "PROVIDER_SUSPENDED" ? "" : null);
      if (loginError.response?.data?.code === "EMAIL_NOT_VERIFIED") {
        setUnverifiedEmail(email.trim());
      }
      setError(getAuthErrorMessage(loginError));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setError("");
    setResendMessage("");
    setResendingVerification(true);
    try {
      const response = await resendVerification(unverifiedEmail);
      setResendMessage(response.message);
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError));
    } finally {
      setResendingVerification(false);
    }
  };

  return (
    <div className="auth-page">
      <LanguageSwitch />
      <main className="auth-shell login-shell">
        <section className="auth-story">
          <Link to="/" className="auth-brand" aria-label="HelpLagbe home">
            <span className="auth-brand-mark">H</span>
            <span>Help<span>Lagbe</span></span>
          </Link>

          <div className="auth-story-content">
            <span className="auth-story-kicker">WELCOME BACK</span>
            <h1>
              <T>Your local help,</T>
              <br />
              <span>all in one place.</span>
            </h1>
            <p>
              Pick up where you left off: review requests, compare quotations,
              and keep service updates close.
            </p>
            <div className="auth-story-points">
              <span><Check size={16} /> Requests and bookings in one workspace</span>
              <span><Check size={16} /> Clear updates from the people involved</span>
              <span><ShieldCheck size={16} /> Your account stays yours</span>
            </div>
            <div className="auth-story-note">
              <ShieldCheck size={18} />
              <span>Secure sign-in for customers and service providers.</span>
            </div>
          </div>
          <span className="auth-story-orbit auth-story-orbit-one" />
          <span className="auth-story-orbit auth-story-orbit-two" />
        </section>

        <section className="auth-panel">
          <div className="auth-card">
            <div className="auth-heading">
              <span className="auth-eyebrow">YOUR HELP LAGBE ACCOUNT</span>
              <h2><T>Welcome back</T></h2>
              <p>Log in to continue to your workspace.</p>
            </div>

            <form onSubmit={handleSubmit} className="auth-form">
              <div className="auth-field">
                <label htmlFor="email"><T>Email address</T></label>
                <div className="auth-input-wrapper">
                  <Mail size={17} aria-hidden="true" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setUnverifiedEmail("");
                      setResendMessage("");
                    }}
                    required
                  />
                </div>
              </div>

              <div className="auth-field">
                <label htmlFor="password"><T>Password</T></label>
                <div className="auth-input-wrapper">
                  <LockKeyhole size={17} aria-hidden="true" />
                  <input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </div>
              </div>

              {error && <p className="auth-error" role="alert">{error}</p>}
              {appeal !== null && <div>
                <label htmlFor="appeal">Appeal suspension</label>
                <textarea id="appeal" maxLength={1000} value={appeal} onChange={e => setAppeal(e.target.value)} />
                <button type="button" disabled={submitting || !appeal.trim()} onClick={sendAppeal}>Submit appeal</button>
              </div>}
              <p role="status">{appealStatus}</p>
              {unverifiedEmail && (
                <>
                  <p className="auth-switch">
                    <button
                      type="button"
                      className="auth-resend-button"
                      onClick={handleResendVerification}
                      disabled={resendingVerification}
                    >
                      {resendingVerification
                        ? "Sending verification email..."
                        : "Resend verification email"}
                    </button>
                  </p>
                  {resendMessage && (
                    <p className="auth-success" role="status">
                      {resendMessage}
                    </p>
                  )}
                </>
              )}

              <button type="submit" className="auth-submit" disabled={submitting}>
                <T>{submitting ? "Logging in..." : "Log in"}</T>
                {!submitting && <ArrowRight size={17} aria-hidden="true" />}
              </button>
            </form>

            <p className="auth-switch">
              <Link to="/forgot-password"><T>Forgot your password?</T></Link>
            </p>
            <p className="auth-switch">
              Don&apos;t have an account? <Link to="/register"><T>Create account</T></Link>
            </p>
            <Link to="/" className="auth-back-home"><T>← Back to home</T></Link>
          </div>
        </section>
      </main>
    </div>
  );
}

export default Login;

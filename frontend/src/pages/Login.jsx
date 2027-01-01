import { AccountHeader, PasswordInput } from "./AuthControls";
import api from "../services/api";
import { T } from "../Language";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Check, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/useAuth";
import "./auth.css";

function Login() {
  const { login, resendVerification, getAuthErrorMessage } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();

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
      if (data.user.role === "customer" && state?.from?.pathname === "/customer/requests/new") {
        navigate({ pathname: "/customer/requests/new", search: state.from.search }, { replace: true });
      } else {
        navigate(dashboardPaths[data.user.role] || "/");
      }
    } catch (loginError) {
      setAppeal(
        ["PROVIDER_SUSPENDED", "CUSTOMER_SUSPENDED"].includes(
          loginError.response?.data?.code
        ) ? "" : null
      );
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
      <main className="auth-shell login-shell">
        <section className="auth-story">
          <AccountHeader />

          <div className="auth-story-content">
            <span className="auth-story-kicker"><T>WELCOME BACK</T></span>
            <h1>
              <T>Your local help,</T>
              <br />
              <span><T>all in one place.</T></span>
            </h1>
            <p>
              <T>Review quotes, message your provider and track each booking.</T>
            </p>
            <div className="auth-story-points">
              <span><Check size={16} /> <T>Requests and bookings in one workspace</T></span>
              <span><Check size={16} /> <T>Clear updates from the people involved</T></span>
              <span><ShieldCheck size={16} /> <T>Payment history and invoices</T></span>
            </div>
            <div className="auth-story-note">
              <ShieldCheck size={18} />
              <span><T>Secure sign-in for customers and service providers.</T></span>
            </div>
          </div>
          <span className="auth-story-orbit auth-story-orbit-one" />
          <span className="auth-story-orbit auth-story-orbit-two" />
        </section>

        <section className="auth-panel">
          <div className="auth-card">
            <div className="auth-heading">
              <span className="auth-eyebrow"><T>HELPLAGBE ACCOUNT</T></span>
              <h2><T>Welcome back</T></h2>
              <p><T>Log in to continue to your workspace.</T></p>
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
                <div className="auth-password-label">
                  <label htmlFor="password"><T>Password</T></label>
                  <Link to="/forgot-password"><T>Forgot your password?</T></Link>
                </div>
                <div className="auth-input-wrapper">
                  <LockKeyhole size={17} aria-hidden="true" />
                  <PasswordInput
                    id="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </div>
              </div>

              {error && <p className="auth-error" role="alert">{error}</p>}
              {appeal !== null && <div className="auth-field auth-appeal">
                <label htmlFor="appeal"><T>Appeal suspension</T></label>
                <textarea className="auth-textarea" rows={4} id="appeal" maxLength={1000} value={appeal} onChange={e => setAppeal(e.target.value)} />
                <button className="auth-submit" type="button" disabled={submitting || !appeal.trim()} onClick={sendAppeal}><T>Submit appeal</T></button>
              </div>}
              {appealStatus && <p className="auth-notice" role="status">{appealStatus}</p>}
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
              <T>New to HelpLagbe?</T> <Link to="/register"><T>Create account</T></Link>
            </p>
            <Link to="/" className="auth-back-home"><T>← Back to home</T></Link>
          </div>
        </section>
      </main>
    </div>
  );
}

export default Login;

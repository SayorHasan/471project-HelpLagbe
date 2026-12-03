
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { UserRound, BriefcaseBusiness, Mail, LockKeyhole, Phone } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import "./auth.css";

function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialRole = searchParams.get("role") === "provider"
    ? "provider"
    : "customer";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState(initialRole);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);

    try {
      const data = await register({
        name,
        email,
        phone,
        password,
        role,
        });

        if (data.user.role === "customer") {
        navigate("/customer/dashboard");
        } else if (data.user.role === "provider") {
        navigate("/provider/dashboard");
        }
    } catch (error) {
      setError(
        error.response?.data?.message ||
        "Registration failed. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card register-card">
        <Link to="/" className="auth-brand">
          Help<span>Lagbe</span>
        </Link>

        <div className="auth-heading">
          <h1>Create your account</h1>
          <p>Join HelpLagbe and get started today.</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-field">
            <label>Choose your account type</label>

            <div className="role-selection">
              <button
                type="button"
                className={`role-option ${role === "customer" ? "selected" : ""}`}
                onClick={() => setRole("customer")}
              >
                <UserRound size={22} />
                <span>Customer</span>
                <small>Hire professionals</small>
              </button>

              <button
                type="button"
                className={`role-option ${role === "provider" ? "selected" : ""}`}
                onClick={() => setRole("provider")}
              >
                <BriefcaseBusiness size={22} />
                <span>Provider</span>
                <small>Offer your services</small>
              </button>
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="name">Full name</label>
            <div className="auth-input-wrapper">
              <UserRound size={18} />
              <input
                id="name"
                type="text"
                placeholder="Enter your full name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={2}
                maxLength={80}
                required
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="register-email">Email address</label>
            <div className="auth-input-wrapper">
              <Mail size={18} />
              <input
                id="register-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="phone">Phone number</label>
            <div className="auth-input-wrapper">
              <Phone size={18} />
              <input
                id="phone"
                type="tel"
                placeholder="Enter your phone number"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="register-password">Password</label>
            <div className="auth-input-wrapper">
              <LockKeyhole size={18} />
              <input
                id="register-password"
                type="password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                required
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="confirm-password">Confirm password</label>
            <div className="auth-input-wrapper">
              <LockKeyhole size={18} />
              <input
                id="confirm-password"
                type="password"
                placeholder="Enter your password again"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </div>
          </div>

          {role === "provider" && (
            <p className="provider-notice">
              Provider accounts require admin verification before you can
              offer services on HelpLagbe.
            </p>
          )}

          {error && <p className="auth-error">{error}</p>}

          <button
            type="submit"
            className="auth-submit"
            disabled={submitting}
          >
            {submitting ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Log in</Link>
        </p>

        <Link to="/" className="auth-back">
          ← Back to home
        </Link>
      </div>
    </div>
  );
}

export default Register;

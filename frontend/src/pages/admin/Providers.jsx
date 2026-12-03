
import { useEffect, useState } from "react";
import {
  ShieldCheck,
  Clock3,
  Mail,
  Phone,
  MapPin,
  Check,
  X,
  RefreshCw,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import {
  getPendingProviders,
  updateProviderStatus,
} from "../../services/adminService";

function Providers() {
  const { token } = useAuth();

  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [processingId, setProcessingId] = useState(null);

  const fetchProviders = async () => {
    try {
      setLoading(true);
      setError("");

      const data = await getPendingProviders(token);
      setProviders(data.providers);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load provider applications."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProviders();
  }, []);

  const handleDecision = async (providerId, status) => {
    const action = status === "approved" ? "approve" : "reject";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} this provider?`
    );

    if (!confirmed) return;

    try {
      setProcessingId(providerId);
      setError("");

      await updateProviderStatus(providerId, status, token);

      setProviders((currentProviders) =>
        currentProviders.filter(
          (provider) => provider._id !== providerId
        )
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          `Failed to ${action} provider.`
      );
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="admin-providers-page">
      <section className="providers-page-heading">
        <div>
          <span className="dashboard-eyebrow">
            ADMINISTRATION
          </span>
          <h1>Provider Verification</h1>
          <p>
            Review provider applications and manage account verification.
          </p>
        </div>

        <button
          className="providers-refresh-button"
          onClick={fetchProviders}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </section>

      <section className="providers-summary">
        <div className="providers-summary-icon">
          <Clock3 size={22} />
        </div>
        <div>
          <span>Pending Applications</span>
          <h2>{providers.length}</h2>
        </div>
      </section>

      {error && (
        <div className="providers-error">
          {error}
        </div>
      )}

      {loading ? (
        <div className="providers-message">
          Loading provider applications...
        </div>
      ) : providers.length === 0 ? (
        <div className="providers-empty-state">
          <div className="providers-empty-icon">
            <ShieldCheck size={32} />
          </div>
          <h2>No pending applications</h2>
          <p>
            New provider applications will appear here when
            providers register on HelpLagbe.
          </p>
        </div>
      ) : (
        <div className="providers-list">
          {providers.map((provider) => (
            <article
              className="provider-review-card"
              key={provider._id}
            >
              <div className="provider-review-header">
                <div className="provider-avatar">
                  {provider.name?.charAt(0).toUpperCase()}
                </div>

                <div className="provider-review-identity">
                  <h3>{provider.name}</h3>
                  <span>Service Provider</span>
                </div>

                <span className="provider-pending-badge">
                  <Clock3 size={13} />
                  Pending
                </span>
              </div>

              <div className="provider-review-details">
                <div>
                  <Mail size={16} />
                  {provider.email}
                </div>

                <div>
                  <Phone size={16} />
                  {provider.phone || "Not provided"}
                </div>

                <div>
                  <MapPin size={16} />
                  {provider.address || "Address not provided"}
                </div>
              </div>

              <div className="provider-review-footer">
                <span>
                  Applied:{" "}
                  {new Date(provider.createdAt).toLocaleDateString()}
                </span>

                <div className="provider-review-actions">
                  <button
                    className="provider-reject-button"
                    onClick={() =>
                      handleDecision(provider._id, "rejected")
                    }
                    disabled={processingId === provider._id}
                  >
                    <X size={16} />
                    Reject
                  </button>

                  <button
                    className="provider-approve-button"
                    onClick={() =>
                      handleDecision(provider._id, "approved")
                    }
                    disabled={processingId === provider._id}
                  >
                    <Check size={16} />
                    Approve
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default Providers;

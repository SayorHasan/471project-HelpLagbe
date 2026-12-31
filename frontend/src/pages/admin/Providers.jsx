import { T } from "../../Language";

import { useEffect, useState } from "react";
import {
  ShieldCheck,
  Clock3,
  Mail,
  Phone,
  MapPin,
  Check,
  Download,
  FileText,
  X,
  RefreshCw,
  Eye,
} from "lucide-react";

import {
  downloadProviderVerificationDocument,
  getPendingProviders,
  updateProviderStatus,
} from "../../services/adminService";
import ReasonDialog from "../../components/admin/ReasonDialog";
import { refreshWorkspaceState } from "../../utils/workspaceState";
import "./providers.css";

const rejectionReasons = [
  "incomplete_documents",
  "verification_failed",
  "policy_violation",
  "fraud_risk",
  "other",
];
const rejectionReasonLabels = {
  incomplete_documents: "Incomplete documents",
  verification_failed: "Verification failed",
  policy_violation: "Policy violation",
  fraud_risk: "Fraud risk",
  other: "Other",
};

function Providers() {
  const [providers, setProviders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [processingId, setProcessingId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [previewingId, setPreviewingId] = useState(null);
  const [previewedDocument, setPreviewedDocument] = useState(null);
  const [rejectionTarget, setRejectionTarget] = useState(null);

  useEffect(
    () => () => {
      if (previewedDocument?.url) {
        window.URL.revokeObjectURL(previewedDocument.url);
      }
    },
    [previewedDocument]
  );

  const fetchProviders = async (page = 1, append = false) => {
    try {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError("");

      const data = await getPendingProviders({ page, limit: 20 });
      setProviders((current) =>
        append ? [...current, ...data.providers] : data.providers
      );
      setPagination({
        page: data.page,
        total: data.total,
        totalPages: data.totalPages,
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load provider applications."
      );
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    let active = true;

    getPendingProviders({ page: 1, limit: 20 })
      .then((data) => {
        if (active) {
          setProviders(data.providers);
          setPagination({
            page: data.page,
            total: data.total,
            totalPages: data.totalPages,
          });
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err.response?.data?.message ||
              "Unable to load provider applications."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const [checks, setChecks] = useState({});
  const handleDecision = async (providerId, status) => {
    if (status === "rejected") {
      setRejectionTarget(
        providers.find((provider) => provider._id === providerId) || null
      );
      return;
    }

    if (!checks[providerId]?.identity || !checks[providerId]?.certificate) {
      setError("Review the national ID and professional certificate before approval.");
      return;
    }
    const confirmed = window.confirm("Are you sure you want to approve this provider?");
    if (!confirmed) return;

    try {
      setProcessingId(providerId);
      setError("");

<<<<<<< HEAD
      await updateProviderStatus(providerId, status, { checks: checks[providerId] });
=======
      await updateProviderStatus(providerId, status);
      refreshWorkspaceState();
>>>>>>> 777ea14 (admin fix)

      setProviders((currentProviders) =>
        currentProviders.filter(
          (provider) => provider._id !== providerId
        )
      );
      setPagination((current) => ({
        ...current,
        total: Math.max(0, current.total - 1),
      }));
      setPreviewedDocument((current) =>
        current?.providerId === providerId ? null : current
      );
    } catch (err) {
      setError(err.response?.data?.message || "Failed to approve provider.");
    } finally {
      setProcessingId(null);
    }
  };

  const submitRejection = async ({ reasonCode, reason }) => {
    if (!rejectionTarget) return;
    const providerId = rejectionTarget._id;

    try {
      setProcessingId(providerId);
      setError("");
      await updateProviderStatus(providerId, "rejected", { reasonCode, reason });
      refreshWorkspaceState();
      setProviders((current) =>
        current.filter((provider) => provider._id !== providerId)
      );
      setPagination((current) => ({
        ...current,
        total: Math.max(0, current.total - 1),
      }));
      setPreviewedDocument((current) =>
        current?.providerId === providerId ? null : current
      );
      setRejectionTarget(null);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to reject provider."
      );
    } finally {
      setProcessingId(null);
    }
  };
  const handleDocumentDownload = async (provider) => {
    try {
      setDownloadingId(provider._id);
      setError("");

      const document = await downloadProviderVerificationDocument(
        provider._id
      );
      const url = window.URL.createObjectURL(document);
      const link = window.document.createElement("a");
      link.href = url;
      link.download =
        provider.verificationDocument?.originalName || "verification-document";
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to download the verification document."
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDocumentPreview = async (provider) => {
    if (previewedDocument?.providerId === provider._id) {
      setPreviewedDocument(null);
      return;
    }

    try {
      setPreviewingId(provider._id);
      setError("");

      const document = await downloadProviderVerificationDocument(
        provider._id
      );
      setPreviewedDocument({
        providerId: provider._id,
        url: window.URL.createObjectURL(document),
        mimeType:
          provider.verificationDocument?.mimeType || document.type,
        originalName:
          provider.verificationDocument?.originalName || "Verification document",
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to preview the verification document."
      );
    } finally {
      setPreviewingId(null);
    }
  };

  return (
    <div className="admin-providers-page">
      <section className="providers-page-heading">
        <div>
          <span className="dashboard-eyebrow">
            ADMINISTRATION
          </span>
          <h1><T>Provider Verification</T></h1>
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
          <T>Refresh</T>
        </button>
      </section>

      <section className="providers-summary">
        <div className="providers-summary-icon">
          <Clock3 size={22} />
        </div>
        <div>
          <span>Pending Applications</span>
          <h2>{pagination.total}</h2>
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
          <h2><T>No pending applications</T></h2>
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

              <div className="provider-review-profile">
                <div>
                  <span>Experience</span>
                  <strong>{provider.experienceYears} years</strong>
                </div>
                <div>
                  <span><T>Service areas</T></span>
                  <strong>{provider.serviceAreas?.join(", ") || "Not provided"}</strong>
                </div>
                <div>
                  <span>Categories</span>
                  <strong>{provider.serviceCategories?.join(", ") || "Not provided"}</strong>
                </div>
                <div>
                  <span><T>Skills</T></span>
                  <strong>{provider.skills?.join(", ") || "Not provided"}</strong>
                </div>
              </div>

              <fieldset className="review-checklist">
                <legend><T>Application review</T></legend>
                {["identity", "certificate"].map(key => <label key={key}>
                  <input type="checkbox" disabled={!provider.verificationDocument}
                    checked={Boolean(checks[provider._id]?.[key])}
                    onChange={event => setChecks(prev => ({ ...prev,
                      [provider._id]: { ...prev[provider._id], [key]: event.target.checked },
                    }))} />
                  <T>{key === "identity" ? "National ID reviewed" : "Professional certificate reviewed"}</T>
                </label>)}
              </fieldset>
              <div className="provider-document-row">
                {provider.verificationDocument ? (
                  <>
                    <span className="provider-document-name">
                      <FileText size={16} aria-hidden="true" />
                      {provider.verificationDocument.originalName}
                    </span>
                    <div className="provider-document-actions">
                      <button
                        type="button"
                        className="provider-document-button"
                        onClick={() => handleDocumentPreview(provider)}
                        disabled={Boolean(previewingId)}
                      >
                        <Eye size={15} aria-hidden="true" />
                        {previewingId === provider._id
                          ? "Loading preview..."
                          : previewedDocument?.providerId === provider._id
                            ? "Close preview"
                            : "Preview"}
                      </button>
                      <button
                        type="button"
                        className="provider-document-button"
                        onClick={() => handleDocumentDownload(provider)}
                        disabled={downloadingId === provider._id}
                      >
                        <Download size={15} aria-hidden="true" />
                        {downloadingId === provider._id
                          ? "Downloading..."
                          : "Download"}
                      </button>
                    </div>
                  </>
                ) : (
                  <span className="provider-document-missing">
                    No verification document was submitted.
                  </span>
                )}
              </div>

              {previewedDocument?.providerId === provider._id && (
                <div className="provider-document-review">
                  <div className="provider-document-preview">
                    {previewedDocument.mimeType.startsWith("image/") ? (
                      <img
                        src={previewedDocument.url}
                        alt={previewedDocument.originalName}
                      />
                    ) : previewedDocument.mimeType === "application/pdf" ? (
                      <iframe
                        src={previewedDocument.url}
                        title={previewedDocument.originalName}
                      />
                    ) : (
                      <p>This file type cannot be previewed in the browser.</p>
                    )}
                  </div>
                  <div className="provider-document-review-actions">
                    <span>Review application</span>
                    <div className="provider-review-actions">
                      <button
                        type="button"
                        className="provider-reject-button"
                        onClick={() =>
                          handleDecision(provider._id, "rejected")
                        }
                        disabled={processingId === provider._id}
                      >
                        <X size={16} />
                        <T>Reject</T>
                      </button>
                      <button
                        type="button"
                        className="provider-approve-button"
                        onClick={() =>
                          handleDecision(provider._id, "approved")
                        }
                        disabled={processingId === provider._id}
                      >
                        <Check size={16} />
                        <T>Approve</T>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="provider-review-footer">
                <span>
                  Applied:{" "}
                  {new Date(provider.createdAt).toLocaleDateString()}
                </span>

                {previewedDocument?.providerId !== provider._id && (
                  <div className="provider-review-actions">
                    <button
                      type="button"
                      className="provider-reject-button"
                      onClick={() =>
                        handleDecision(provider._id, "rejected")
                      }
                      disabled={processingId === provider._id}
                    >
                      <X size={16} />
                      <T>Reject</T>
                    </button>

                    <button
                      type="button"
                      className="provider-approve-button"
                      onClick={() =>
                        handleDecision(provider._id, "approved")
                      }
                      disabled={processingId === provider._id}
                    >
                      <Check size={16} />
                      <T>Approve</T>
                    </button>
                  </div>
                )}
                {!loading && pagination.page < pagination.totalPages && (
                  <button
                    type="button"
                    className="providers-refresh-button"
                    onClick={() => fetchProviders(pagination.page + 1, true)}
                    disabled={loadingMore}
                  >
                    {loadingMore ? "Loading..." : "Load more applications"}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {rejectionTarget && (
        <ReasonDialog
          title={`Reject ${rejectionTarget.name}'s application`}
          description="Select a reason category and provide details. The provider will receive a saved notification."
          reasonCodes={rejectionReasons}
          reasonLabels={rejectionReasonLabels}
          submitLabel="Reject application"
          saving={processingId === rejectionTarget._id}
          onCancel={() => setRejectionTarget(null)}
          onSubmit={submitRejection}
        />
      )}
    </div>
  );
}

export default Providers;

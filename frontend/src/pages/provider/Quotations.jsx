import { T } from "../../Language";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ClipboardList, RefreshCw } from "lucide-react";
import QuotationNegotiationPanel from "../../components/common/QuotationNegotiationPanel";
import { useAuth } from "../../context/useAuth";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import {
  acceptQuotation,
  createCounterOffer,
  getProviderQuotations,
} from "../../services/quotationService";
import "./quotations.css";

const formatPrice = (price) => `৳${Number(price).toLocaleString("en-BD")}`;
const formatRequestTime = (date) =>
  new Date(date).toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    dateStyle: "medium",
    timeStyle: "short",
  });

function ProviderQuotations() {
  const { user } = useAuth();
  const socket = useRealtimeSocket();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const targetRequestId = searchParams.get("requestId");
  const targetQuotationId = searchParams.get("quotationId");
  const shouldFocusRevision = searchParams.get("revise") === "1";
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [acceptingId, setAcceptingId] = useState(null);
  const highlightedQuotationId = quotations.find(
    (quotation) =>
      quotation._id === targetQuotationId ||
      quotation.request?._id === targetRequestId
  )?._id;

  const fetchQuotations = useCallback(async () => {
    try {
      const data = await getProviderQuotations();
      setQuotations(data.quotations || []);
      setError("");
    } catch (fetchError) {
      setError(
        fetchError.response?.data?.message ||
          "Unable to load your quotations."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getProviderQuotations()
      .then((data) => {
        if (active) {
          setQuotations(data.quotations || []);
          setError("");
        }
      })
      .catch((fetchError) => {
        if (active) {
          setError(
            fetchError.response?.data?.message ||
              "Unable to load your quotations."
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

  useEffect(() => {
    if (!socket) return undefined;

    const refresh = () => fetchQuotations();
    socket.on("connect", refresh);
    socket.on("quotation:updated", refresh);
    socket.on("request:updated", refresh);
    socket.on("booking:created", refresh);
    socket.on("booking:updated", refresh);

    return () => {
      socket.off("connect", refresh);
      socket.off("quotation:updated", refresh);
      socket.off("request:updated", refresh);
      socket.off("booking:created", refresh);
      socket.off("booking:updated", refresh);
    };
  }, [fetchQuotations, socket]);

  useEffect(() => {
    if (loading || !highlightedQuotationId) return;
    document
      .getElementById(`provider-quotation-${highlightedQuotationId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightedQuotationId, loading]);

  const handleCounterOffer = async (quotation, price, message) => {
    await createCounterOffer(quotation._id, price, message);
    await fetchQuotations();
  };

  const handleAccept = async (quotation) => {
    if (
      !window.confirm(
        `Accept the customer's latest offer of ${formatPrice(quotation.price)}?`
      )
    ) {
      return;
    }

    try {
      setAcceptingId(quotation._id);
      setError("");
      await acceptQuotation(quotation._id, quotation.request._id);
      navigate("/provider/bookings");
    } catch (acceptError) {
      setError(
        acceptError.response?.data?.message ||
          "Unable to accept this offer."
      );
    } finally {
      setAcceptingId(null);
    }
  };

  return (
    <div className="provider-quotations-page">
      <header className="provider-quotations-header">
        <div>
          <span className="dashboard-eyebrow">PROVIDER WORKSPACE</span>
          <h1><T>My Quotations</T></h1>
          <p>Review customer responses and negotiate your pending offers.</p>
        </div>
        <button
          type="button"
          className="provider-quotations-refresh"
          onClick={() => fetchQuotations()}
          disabled={loading}
        >
          <RefreshCw size={16} />
          <T>Refresh</T>
        </button>
      </header>

      {error && <p className="provider-quotations-error">{error}</p>}

      {loading ? (
        <div className="provider-quotations-empty">
          <RefreshCw size={24} className="find-spin" />
          <p>Loading your quotations...</p>
        </div>
      ) : quotations.length === 0 ? (
        <div className="provider-quotations-empty">
          <ClipboardList size={28} />
          <h2><T>No quotations submitted yet</T></h2>
          <p>Submit an offer from the available service requests page.</p>
          <Link to="/provider/requests"><T>Find service requests</T></Link>
        </div>
      ) : (
        <div className="provider-quotations-list">
          {quotations.map((quotation) => (
            <article
              id={`provider-quotation-${quotation._id}`}
              className={`provider-quotation-card ${
                quotation._id === highlightedQuotationId
                  ? "provider-quotation-card-notified"
                  : ""
              }`}
              key={quotation._id}
            >
              <div className="provider-quotation-heading">
                <div>
                  <span>{quotation.request?.category || "Service request"}</span>
                  <h2>
                    {quotation.request?.title ||
                      quotation.request?.requestId ||
                      "Request"}
                  </h2>
                </div>
                <span className={`provider-quotation-status status-${quotation.status}`}>
                  {quotation.status}
                </span>
              </div>

              <p>
                Customer: {quotation.request?.customer?.name || "Customer"}
              </p>
              {quotation.request?.description && (
                <p className="provider-quotation-description">
                  {quotation.request.description}
                </p>
              )}
              {(quotation.request?.area || quotation.request?.address) && (
                <p>
                  Location:{" "}
                  {quotation.request.customArea && `${quotation.request.customArea} · `}
                  {quotation.request.area
                    ? `${quotation.request.area} · ${quotation.request.address}`
                    : quotation.request.address}
                </p>
              )}
              {quotation.request?.preferredStart && (
                <p>
                  Preferred service time:{" "}
                  {formatRequestTime(quotation.request.preferredStart)}
                </p>
              )}
              {quotation.status === "cancelled" && (
                <p className="provider-quotation-cancelled">
                  The customer cancelled this request.
                </p>
              )}
              {quotation.status === "accepted" && quotation.request?.booking && (
                <Link to={`/provider/bookings/${quotation.request.booking}`}>
                  <T>View booking</T>
                </Link>
              )}

              <QuotationNegotiationPanel
                quotation={quotation}
                user={user}
                onCounterOffer={(price, message) =>
                  handleCounterOffer(quotation, price, message)
                }
                onAccept={() => handleAccept(quotation)}
                accepting={acceptingId === quotation._id}
                autoFocusRevision={
                  shouldFocusRevision &&
                  quotation._id === targetQuotationId
                }
              />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default ProviderQuotations;

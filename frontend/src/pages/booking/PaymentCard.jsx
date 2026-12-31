import api from "../../services/api";
import { T } from "../../Language";
import { useCallback, useEffect, useRef, useState } from "react";
import { Receipt, CreditCard, Banknote } from "lucide-react";
import { Link } from "react-router-dom";
import { startCheckout, refreshPayment, requestCashPayment, confirmCashPayment } from "../../services/paymentService";

const formatPrice = (amount) => `৳${Number(amount).toLocaleString("en-BD")}`;

export default function PaymentCard({ booking, isCustomer, isProvider, onPaymentChange, focused = false }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bookingId = booking._id;
  const status = booking.paymentStatus || "unpaid";
  const method = booking.paymentMethod ||
    (status !== "unpaid" && (booking.stripeCheckoutSessionId || booking.stripePaymentAttemptId || booking.stripePaymentIntentId) ? "card" : null);
  const [localEnabled, setLocalEnabled] = useState(false);
  useEffect(() => {
    if (isCustomer && booking.status === "completed" && status === "unpaid")
      api.get("/payments/local").then(res => setLocalEnabled(Boolean(res.data.available))).catch(() => {});
  }, [isCustomer, booking.status, status]);
  const local = method === "sslcommerz";
  const cashPending = method === "cash" && status === "pending";
  const sessionId =
    booking.stripeCheckoutSessionId ||
    booking.stripePaymentAttemptId ||
    bookingId;
  const autoVerifiedSession = useRef(null);

  const verify = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await refreshPayment(bookingId);
      onPaymentChange(data.payment);
    } catch (err) {
      setError(err.response?.data?.message || "Could not verify payment.");
    } finally {
      setLoading(false);
    }
  }, [bookingId, onPaymentChange]);

  // The browser's success URL never marks the booking paid by itself.
  useEffect(() => {
    if (
      status !== "pending" ||
      cashPending ||
      (!isCustomer && !isProvider) ||
      autoVerifiedSession.current === sessionId
    ) {
      return undefined;
    }

    autoVerifiedSession.current = sessionId;
    const timeout = setTimeout(() => {
      void verify();
    }, 0);
    return () => clearTimeout(timeout);
  }, [status, cashPending, isCustomer, isProvider, sessionId, verify]);

  const runAction = async (action, fallback) => {
    setLoading(true);
    setError("");
    try {
      const data = await action();
      onPaymentChange(data.payment);
      if (data.checkoutUrl) window.location.assign(data.checkoutUrl);
    } catch (err) {
      setError(err.response?.data?.message || fallback);
    } finally {
      setLoading(false);
    }
  };

  const payLocal = () => runAction(async () =>
    (await api.post("/payments/bookings/" + bookingId + "/local")).data, "Local checkout is unavailable.");
  const pay = () => runAction(() => startCheckout(bookingId), "Could not start card payment.");
  const cash = () => runAction(() => requestCashPayment(bookingId), "Could not select cash payment.");
  const decide = (received) => runAction(
    () => confirmCashPayment(bookingId, received), "Could not update cash payment."
  );

  return (
    <section className={`bd-section bd-payment-card${focused ? " bd-payment-card-focused" : ""}`}>
      {booking.hasActiveDispute && <p className="bd-payment-unavailable" role="status">Payout is on hold while a support dispute is open. Payment status is unchanged.</p>}
      <div className="bd-card-heading">
        <Receipt size={18} />
        <h2><T>Payment</T></h2>
      </div>
      <span className={`bd-payment-state bd-payment-${status}`}>
        {status === "paid" ? "Paid" : cashPending ? "Awaiting provider" : status === "pending" ? "Pending" : "Unpaid"}
      </span>
      {booking.refund && <p><T>Refund</T> · <T>{booking.refund.status}</T></p>}
      <div className="bd-payment-amount">
        <span>{status === "paid" ? "Total paid" : "Total amount due"}</span>
        <strong>{formatPrice(booking.paymentAmount ?? booking.agreedPrice)}</strong>
        {method && <span>{local ? booking.localChannel || "SSLCOMMERZ" : method === "card" ? "Card payment" : "Cash payment"}</span>}
      </div>
      {!focused && booking.status === "completed" && (isCustomer || isProvider) && (
        <Link className="bd-payment-refresh" to={`/${isCustomer ? "customer" : "provider"}/bookings/${bookingId}/payment`}><T>Open payment screen</T></Link>
      )}
      {status === "paid" && booking.paymentPaidAt && (
        <p>{local ? "Verified by SSLCOMMERZ" : method === "cash" ? "Confirmed by provider" : "Verified by Stripe"} on {new Date(booking.paymentPaidAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</p>
      )}
      {status !== "paid" && booking.status !== "completed" && (
        <p>Payment becomes available after the service is completed.</p>
      )}
      {status === "unpaid" && booking.cashReceiptStatus === "not-received" && (
        <p>The provider marked the cash as not received. Choose a payment method again.</p>
      )}
      {status === "unpaid" && booking.status === "completed" && isProvider && (
        <p>Waiting for the customer to make payment.</p>
      )}
      {status === "unpaid" && booking.status === "completed" && isCustomer && (
        <>
          {localEnabled && <button className="bd-payment-button" disabled={loading} type="button"
            onClick={payLocal}>bKash / Nagad · SSLCOMMERZ</button>}
          <p>Choose how you want to pay.</p>
          <button className="bd-payment-button" type="button" onClick={pay} disabled={loading}>
            <CreditCard size={16} /> <T>Pay by card</T>
          </button>
          <button className="bd-payment-refresh" type="button" onClick={cash} disabled={loading}>
            <Banknote size={16} /> <T>Pay by cash</T>
          </button>
        </>
      )}
      {status === "pending" && local && isCustomer && (
        <button className="bd-payment-button" type="button" onClick={payLocal} disabled={loading}>
          <T>Resume local checkout</T>
        </button>
      )}
      {status === "pending" && !cashPending && !local && isCustomer && (
        <>
          <button className="bd-payment-button" type="button" onClick={pay} disabled={loading}>
            {loading ? "Please wait..." : "Resume card payment"}
          </button>
          <button className="bd-payment-refresh" type="button" onClick={cash} disabled={loading}>
            <T>Switch to cash</T>
          </button>
        </>
      )}
      {cashPending && isCustomer && (
        <p>Pay the agreed amount directly to the professional. They must confirm receipt before this booking is marked paid.</p>
      )}
      {cashPending && isProvider && (
        <>
          <p>Confirm only if you have actually received the full cash amount.</p>
          <button className="bd-payment-button" type="button" onClick={() => decide(true)} disabled={loading}>
            <T>Confirm cash received</T>
          </button>
          <button className="bd-payment-refresh" type="button" onClick={() => decide(false)} disabled={loading}>
            <T>Not received</T>
          </button>
        </>
      )}
      {cashPending && (isCustomer || isProvider) && (
        <button className="bd-payment-refresh" type="button" onClick={verify} disabled={loading}>
          <T>Refresh payment status</T>
        </button>
      )}
      {status === "pending" && !cashPending && (isCustomer || isProvider) && (
        <button className="bd-payment-refresh" type="button" onClick={verify} disabled={loading}>
          <T>Refresh payment status</T>
        </button>
      )}
      {error && <p className="bd-review-error" role="alert">{error}</p>}
    </section>
  );
}

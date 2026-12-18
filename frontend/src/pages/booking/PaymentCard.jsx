import { useCallback, useEffect, useState } from "react";
import { Receipt, CreditCard, Banknote } from "lucide-react";
import { startCheckout, refreshPayment, requestCashPayment, confirmCashPayment } from "../../services/paymentService";

const formatPrice = (amount) => `৳${Number(amount).toLocaleString("en-BD")}`;

export default function PaymentCard({ booking, isCustomer, isProvider, onPaymentChange }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bookingId = booking._id;
  const status = booking.paymentStatus || "unpaid";
  const method = booking.paymentMethod ||
    (status !== "unpaid" && (booking.stripeCheckoutSessionId || booking.stripePaymentAttemptId || booking.stripePaymentIntentId) ? "card" : null);
  const cashPending = method === "cash" && status === "pending";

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
    if (status === "pending" && !cashPending && (isCustomer || isProvider)) verify();
  }, [status, cashPending, isCustomer, isProvider, verify]);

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

  const pay = () => runAction(() => startCheckout(bookingId), "Could not start card payment.");
  const cash = () => runAction(() => requestCashPayment(bookingId), "Could not select cash payment.");
  const decide = (received) => runAction(
    () => confirmCashPayment(bookingId, received), "Could not update cash payment."
  );

  return (
    <section className="bd-section bd-payment-card">
      <div className="bd-card-heading">
        <Receipt size={18} />
        <h2>Payment</h2>
      </div>
      <span className={`bd-payment-state bd-payment-${status}`}>
        {status === "paid" ? "Paid" : cashPending ? "Awaiting provider" : status === "pending" ? "Pending" : "Unpaid"}
      </span>
      <p><strong>{formatPrice(booking.paymentAmount ?? booking.agreedPrice)}</strong>
        {method === "card" ? " · Card (Stripe Sandbox)" : method === "cash" ? " · Cash" : ""}
      </p>
      {status === "paid" && booking.paymentPaidAt && (
        <p>{method === "cash" ? "Confirmed by provider" : "Verified by Stripe"} on {new Date(booking.paymentPaidAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</p>
      )}
      {status !== "paid" && booking.status !== "completed" && (
        <p>Payment becomes available after the service is completed.</p>
      )}
      {status === "unpaid" && booking.cashReceiptStatus === "not-received" && (
        <p>The provider marked the cash as not received. Choose a payment method again.</p>
      )}
      {status === "unpaid" && booking.status === "completed" && isCustomer && (
        <>
          <p>Choose how you want to pay.</p>
          <button className="bd-payment-button" type="button" onClick={pay} disabled={loading}>
            <CreditCard size={16} /> Pay by card (test)
          </button>
          <button className="bd-payment-refresh" type="button" onClick={cash} disabled={loading}>
            <Banknote size={16} /> Pay by cash
          </button>
        </>
      )}
      {status === "pending" && !cashPending && isCustomer && (
        <>
          <button className="bd-payment-button" type="button" onClick={pay} disabled={loading}>
            {loading ? "Please wait..." : "Resume test card payment"}
          </button>
          <button className="bd-payment-refresh" type="button" onClick={cash} disabled={loading}>
            Switch to cash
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
            Confirm cash received
          </button>
          <button className="bd-payment-refresh" type="button" onClick={() => decide(false)} disabled={loading}>
            Not received
          </button>
        </>
      )}
      {cashPending && (isCustomer || isProvider) && (
        <button className="bd-payment-refresh" type="button" onClick={verify} disabled={loading}>
          Refresh payment status
        </button>
      )}
      {status === "pending" && !cashPending && (isCustomer || isProvider) && (
        <button className="bd-payment-refresh" type="button" onClick={verify} disabled={loading}>
          Refresh payment status
        </button>
      )}
      {error && <p className="bd-review-error" role="alert">{error}</p>}
    </section>
  );
}

import { T } from "../../Language";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import { getNotificationAction } from "../../utils/notificationActions";
import { getPaymentNotices } from "../../services/paymentService";
import "./paymentDuePrompt.css";

function PaymentDueDialog({ prompt, onDismiss, onPay }) {
  const dialogRef = useRef(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={dialogRef} className="payment-due-dialog" aria-labelledby="payment-due-title"
      onCancel={(event) => { event.preventDefault(); onDismiss(); }}>
      <CheckCircle2 className="payment-due-check" size={40} aria-hidden="true" />
      <h2 id="payment-due-title"><T>Service completed!</T></h2>
      <p>{prompt.jobTitle || "Your service"}</p>
      <div className="payment-due-total">
        <span>Total amount due</span>
        <strong>৳{Number(prompt.amount).toLocaleString("en-BD", { maximumFractionDigits: 2 })}</strong>
      </div>
      <p>Choose card or cash to complete your payment.</p>
      <button type="button" className="payment-due-primary" onClick={onPay}><T>Continue to payment</T></button>
      <button type="button" className="payment-due-secondary" onClick={onDismiss}><T>Pay later</T></button>
    </dialog>
  );
}

export default function PaymentDuePrompt() {
  const { user } = useAuth();
  const socket = useRealtimeSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const ownerId = String(user?.id || user?._id || "");
  const [prompts, setPrompts] = useState([]);
  const dismissed = useRef(new Set());
  const activePrompt = prompts.find((prompt) => prompt.ownerId === ownerId);
  const canPrompt = user?.role === "customer" && !!ownerId;
  const activePaymentPath = activePrompt
    ? getNotificationAction("booking:updated", activePrompt, "customer")?.path : null;

  useEffect(() => {
    if (!canPrompt) return undefined;
    let active = true;
    let version = 0;
    const shouldPrompt = (payload) =>
      payload.paymentAction === "due" &&
      Number.isFinite(Number(payload.amount)) &&
      !dismissed.current.has(`${ownerId}:${payload.bookingId}`) &&
      getNotificationAction("booking:updated", payload, "customer");
    const refresh = async () => {
      const request = ++version;
      try {
        const notices = await getPaymentNotices();
        if (!active || request !== version) return;
        const latestDue = notices.find(shouldPrompt);
        setPrompts((current) => [
          ...current.filter((item) => item.ownerId !== ownerId),
          ...(latestDue ? [{ ...latestDue, ownerId }] : []),
        ]);
      } catch {
        // A failed reminder lookup must not interrupt normal booking access.
      }
    };
    const onUpdate = (payload) => {
      if (!getNotificationAction("booking:updated", payload, "customer")) return;
      version += 1;
      setPrompts((current) => {
        const withoutBooking = current.filter((item) => item.ownerId !== ownerId || item.bookingId !== payload.bookingId);
        return shouldPrompt(payload) ? [...withoutBooking, { ...payload, ownerId }] : withoutBooking;
      });
    };
    refresh();
    socket?.on("connect", refresh);
    socket?.on("booking:updated", onUpdate);
    return () => {
      active = false;
      socket?.off("connect", refresh);
      socket?.off("booking:updated", onUpdate);
    };
  }, [socket, canPrompt, ownerId]);

  const dismiss = () => {
    dismissed.current.add(`${ownerId}:${activePrompt.bookingId}`);
    setPrompts((current) => current.filter((item) => item !== activePrompt));
  };
  if (!canPrompt || !activePrompt || !activePaymentPath || location.pathname === activePaymentPath) return null;

  return <PaymentDueDialog
    key={activePrompt.bookingId}
    prompt={activePrompt}
    onDismiss={dismiss}
    onPay={() => { dismiss(); navigate(activePaymentPath); }}
  />;
}

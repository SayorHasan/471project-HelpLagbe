import { T } from "../../Language";
import { useEffect, useRef, useState } from "react";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import api from "../../services/api";
import "./actions.css";

function Scanner({ onCode, onError }) {
  const video = useRef(null);
  useEffect(() => {
    let stopped = false, stream, timer;
    async function scan() {
      try {
        const { default: decode } = await import("jsqr");
        if (stopped) return;
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped) return stream.getTracks().forEach(track => track.stop());
        const player = video.current;
        player.srcObject = stream;
        await player.play();
        if (stopped) return;
        const canvas = document.createElement("canvas");
        canvas.width = 480;
        canvas.height = Math.round(480 * player.videoHeight / player.videoWidth);
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        timer = setInterval(() => {
          const { width, height } = canvas;
          ctx.drawImage(player, 0, 0, width, height);
          const qr = decode(ctx.getImageData(0, 0, width, height).data, width, height);
          if (/^\d{6}$/.test(qr?.data)) onCode(qr.data);
        }, 220);
      } catch {
        if (!stopped) onError("Camera unavailable. Enter the six digits instead.");
      }
    }
    scan();
    return () => {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach(track => track.stop());
    };
  }, [onCode, onError]);
  return <video ref={video} muted playsInline />;
}

export function VerifyDialog({ target, close, submit }) {
  const dialog = useRef(null);
  const [pending, setPending] = useState(false);
  const [code, setCode] = useState("");
  const [scan, setScan] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={dialog} className="job-dialog" onCancel={close} aria-labelledby="verify-title">
    <form className="job-tools" onSubmit={async e => {
      e.preventDefault();
      if (pending) return;
      setPending(true);
      try {
        await submit(code);
        close();
      } catch (err) {
        setError(err.message);
        setScan(false);
        setCode("");
        setPending(false);
      }
    }}>
      <h2 id="verify-title"><T>{target.status === "completed" ? "Verify completion" : "Verify job start"}</T></h2>
      <strong>{target.customer} · #{target.bookingId.slice(-8).toUpperCase()}</strong>
      <p><T>Match this booking ID with the customer before verifying.</T></p>
      <p><T>Ask the customer to open Booking Details and generate a code.</T></p>
      <label><T>Customer code</T>
        <input disabled={pending} required autoFocus inputMode="numeric" autoComplete="off" maxLength={6}
          pattern="[0-9]{6}" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} />
      </label>
      {scan && !error && !code && <Scanner onCode={setCode} onError={setError} />}
      {error && <p role="alert">{error}</p>}
      <div>
        <button disabled={pending} type="button" onClick={() => { setScan(!scan || Boolean(code || error)); setCode(""); setError(""); }}>
          <T>{scan && !code && !error ? "Stop camera" : "Scan QR code"}</T>
        </button>
        <button type="button" onClick={close}><T>Cancel</T></button>
        <button className="job-primary" disabled={pending || code.length !== 6}><T>Verify</T></button>
      </div>
    </form>
  </dialog>;
}

export function CustomerCode({ booking }) {
  const socket = useRealtimeSocket();
  const [latest, setLatest] = useState(0);
  useEffect(() => {
    function refresh(event) {
      if (event.bookingId === booking._id)
        setLatest(prev => Math.max(prev, Date.parse(event.issuedAt)));
    }
    socket?.on("booking:code-issued", refresh);
    return () => socket?.off("booking:code-issued", refresh);
  }, [booking._id, socket]);
  const [issued, setIssued] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const start = booking.status === "confirmed";
  const replaced = issued && latest > Date.parse(issued.issuedAt);
  const seconds = issued && Math.ceil((issued.deadline - now) / 1000);
  async function issue() {
    setBusy(true);
    setError("");
    try {
      const requestedAt = Date.now();
      const { data } = await api.post("/bookings/" + booking._id + "/code",
        { stage: start ? "in-progress" : "completed" });
      // Measure the server's remaining lifetime against a local baseline, allowing for request latency.
      const deadline = requestedAt + Date.parse(data.expiresAt) - (data.serverTime ?? requestedAt);
      setNow(Date.now());
      setIssued({ ...data, deadline });
      const qr = await import("qrcode").then(m => m.default.toDataURL(data.code, { width: 180 })).catch(() => null);
      setIssued({ ...data, deadline, qr });
    } catch (err) {
      setError(err.response?.data?.message || "Unable to generate code.");
    } finally { setBusy(false); }
  }
  return <section className="job-tools">
    <h2><T>{start ? "Job start code" : "Completion code"}</T></h2>
    <p><T>{start ? "Share only when your provider arrives." : "Share only when the work is complete."}</T></p>
    <strong><T>Booking ID</T> #{booking._id.slice(-8).toUpperCase()}</strong>
    {replaced && <p role="alert"><T>A newer code was generated. Use the latest code.</T></p>}
    {!replaced && seconds > 0 && <div>
      <strong className="job-code">{issued.code}</strong>
      {issued.qr && <img src={issued.qr} alt="Job verification QR code" />}
      <span>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")} <T>remaining</T></span>
    </div>}
    {issued && !replaced && seconds <= 0 && <p><T>Code expired</T></p>}
    <button className="job-primary" disabled={busy} onClick={issue}><T>{issued ? "Regenerate code" : start ? "Generate code" : "Confirm work and generate code"}</T></button>
    {error && <p role="alert">{error}</p>}
  </section>;
}

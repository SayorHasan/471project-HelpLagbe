import { T } from "../../Language";
import { useEffect, useRef, useState } from "react";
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
  const [code, setCode] = useState("");
  const [scan, setScan] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={dialog} className="job-dialog" onCancel={close} aria-labelledby="verify-title">
    <form className="job-tools" onSubmit={e => {
      e.preventDefault();
      close();
      submit(code);
    }}>
      <h2 id="verify-title"><T>{target.status === "completed" ? "Verify completion" : "Verify job start"}</T></h2>
      <p><T>Ask the customer to open Booking Details and generate a code.</T></p>
      <label><T>Customer code</T>
        <input required autoFocus inputMode="numeric" autoComplete="off" maxLength={6}
          pattern="[0-9]{6}" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} />
      </label>
      {scan && !error && !code && <Scanner onCode={setCode} onError={setError} />}
      {error && <p role="alert">{error}</p>}
      <div>
        <button type="button" onClick={() => { setScan(!scan || Boolean(code || error)); setCode(""); setError(""); }}>
          <T>{scan && !code && !error ? "Stop camera" : "Scan QR code"}</T>
        </button>
        <button type="button" onClick={close}><T>Cancel</T></button>
        <button className="job-primary" disabled={code.length !== 6}><T>Verify</T></button>
      </div>
    </form>
  </dialog>;
}

export function CustomerCode({ booking }) {
  const [issued, setIssued] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const start = booking.status === "confirmed";
  const seconds = issued && Math.ceil((Date.parse(issued.expiresAt) - now) / 1000);
  async function issue() {
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/bookings/" + booking._id + "/code",
        { stage: start ? "in-progress" : "completed" });
      setIssued(data);
      const qr = await import("qrcode").then(m => m.default.toDataURL(data.code, { width: 180 })).catch(() => null);
      setIssued({ ...data, qr });
    } catch (err) {
      setError(err.response?.data?.message || "Unable to generate code.");
    } finally { setBusy(false); }
  }
  return <section className="job-tools">
    <h2><T>{start ? "Job start code" : "Completion code"}</T></h2>
    <p><T>{start ? "Share only when your provider arrives." : "Share only when the work is complete."}</T></p>
    {seconds > 0 && <div>
      <strong className="job-code">{issued.code}</strong>
      {issued.qr && <img src={issued.qr} alt="Job verification QR code" />}
      <span>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")} <T>remaining</T></span>
    </div>}
    {issued && seconds <= 0 && <p><T>Code expired</T></p>}
    <button className="job-primary" disabled={busy} onClick={issue}><T>{issued ? "Regenerate code" : "Generate code"}</T></button>
    {error && <p role="alert">{error}</p>}
  </section>;
}

import { useEffect, useState } from "react";
import { T } from "../Language";
import api from "../services/api";
import "./booking/actions.css";

export default function PhoneVerification() {
  const [data, setData] = useState(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get("/phone").then(res => setData(res.data)).catch(() => setError("Cannot check phone status."));
  }, []);
  async function submit(action) {
    setBusy(true);
    setError("");
    try {
      const result = await api.post("/phone", { action, code });
      setData(prev => ({ ...prev, ...result.data }));
      setCode("");
    } catch (err) { setError(err.response?.data?.message || "Please try again later."); }
    finally { setBusy(false); }
  }
  return <section className="job-tools phone-verification">
    <h2><T>Mobile verification</T></h2>
    {!data && !error && <div className="workspace-skeleton" role="status"><T>Loading…</T></div>}
    {data?.phone && <strong>{data.phone}</strong>}
    {data && (data.verified ? <p role="status" className="phone-confirmed"><T>Phone verified</T></p> :
      !data.configured ? <p><T>SMS verification is not configured.</T></p> :
      !data.phone ? <p><T>Save a Bangladesh mobile number first.</T></p> :
      <div>
        <button disabled={busy} onClick={() => submit("send")}><T>{data.sent ? "Resend SMS" : "Send SMS code"}</T></button>
        {data.sent && <>
          <label><T>SMS code</T>
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={10}
              value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} />
          </label>
          <button className="job-primary" disabled={busy || code.length < 4} onClick={() => submit("check")}><T>Verify</T></button>
        </>}
      </div>)}
    {error && <p role="alert">{error}</p>}
  </section>;
}

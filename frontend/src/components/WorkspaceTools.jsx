import { useState, useEffect } from "react";
import { T } from "../Language";
import { useCatalogue } from "../services/catalogue";
import api from "../services/api";
import "./workspaceTools.css";

export function When({ value }) {
  const [now,setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()),60000);
    return () => clearInterval(timer);
  },[]);
  const date = new Date(value);
  if (!value || !Number.isFinite(+date)) return <span>—</span>;
  const minutes = (+date-now)/60000;
  const [scale,unit] = Math.abs(minutes)<60 ? [1,"minute"] : Math.abs(minutes)<1440 ? [60,"hour"] : [1440,"day"];
  return <time dateTime={date.toISOString()}>{new Intl.RelativeTimeFormat("en",{ numeric:"auto" }).format(Math.round(minutes/scale),unit)}
    {" · "}{date.toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Dhaka"})}</time>;
}

export function BookingFilters({ value, change }) {
  const input = key => ({ value:value[key], onChange:e => change({ ...value,[key]:e.target.value }) });
  return <div className="booking-filters">
    <label><T>Search bookings</T><input type="search" placeholder="Name, job, area or ID" {...input("q")} /></label>
    <label><T>From</T><input type="date" max={value.to || undefined} {...input("from")} /></label>
    <label><T>To</T><input type="date" min={value.from || undefined} {...input("to")} /></label>
    <button type="button" onClick={() => change({ q:"",from:"",to:"" })}><T>Reset</T></button>
  </div>;
}

export function Announcement() {
  const { announcement } = useCatalogue();
  return announcement ? <aside role="status" className="workspace-announcement">{announcement}</aside> : null;
}

export function PushSettings() {
  const [key,setKey] = useState("");
  const [active,setActive] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  useEffect(() => {
    if (!("PushManager" in window) || !navigator.serviceWorker) return;
    api.get("/push").then(async ({ data }) => {
      if (!data.key) return;
      const worker = await navigator.serviceWorker.ready;
      const current = await worker.pushManager.getSubscription();
      setActive(Boolean(current));
      setKey(data.key);
    }).catch(() => {});
  },[]);
  async function toggle() {
    setBusy(true);
    try {
      const worker = await navigator.serviceWorker.ready;
      if (active) {
        const current = await worker.pushManager.getSubscription();
        if (current) {
          await api.delete("/push",{ data:{endpoint:current.endpoint} });
          await current.unsubscribe();
        }
      } else {
        const subscription = await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
        try { await api.put("/push",subscription.toJSON()); }
        catch (err) { await subscription.unsubscribe(); throw err; }
      }
      setActive(!active);
      setMessage("");
    } catch { setMessage("Check browser notification permissions and try again."); }
    finally { setBusy(false); }
  }
  return key && <div className="push-settings">
    <button disabled={busy} aria-pressed={active} onClick={toggle}><T>{active ? "Disable push notifications" : "Enable push notifications"}</T></button>
    <span role="status">{message}</span>
  </div>;
}

import { CalendarDays, SlidersHorizontal, Files, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import { useAuth } from "../../context/useAuth";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import { getProviderBookings } from "../../services/bookingService";
import { T } from "../../Language";
import "../../components/customer/CustomerTools.css";
import "./providerTools.css";

export function ProviderTools({ edit = false }) {
  const { refreshWorkspaceState } = useAuth();
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api.get("/availability/tools", { signal: controller.signal }).then(({ data }) => {
      if (!data?.settings || !data.stats || !data.checklist) {
        setMessage("Could not load job preferences.");
        return;
      }
      setData(data);
    }).catch(() => {
      if (!controller.signal.aborted) setMessage("Could not load job preferences.");
    });
    return () => controller.abort();
  }, []);
  if (!data) return message ? <p className="visit-panel" role="alert"><T>{message}</T></p> :
    <div className="workspace-skeleton" role="status"><T>Job preferences</T>…</div>;
  const { checklist, stats, settings } = data;
  const missing = Object.keys(checklist).filter(k => !checklist[k]);
  async function save(next) {
    setMessage("");
    setBusy(true);
    try {
      const response = await api.put("/availability/tools", next);
      setData({ ...data, settings: response.data.settings });
      setMessage("Saved");
      refreshWorkspaceState();
    } catch (e) { setMessage(e.response?.data?.message || "Could not save job preferences."); }
    finally { setBusy(false); }
  }
  const progress = Math.round(100 * (1 - missing.length / (Object.keys(checklist).length || 1)));
  return <section className="visit-panel pro-kit">
    <div className="visit-actions">
      <strong className="pro-heading"><SlidersHorizontal size={19}/><T>Job preferences</T></strong>
      <button type="button" role="switch" aria-label="Accept new work" aria-checked={settings.online}
        className={settings.online ? "visit-primary" : ""} disabled={busy}
        onClick={() => save({ ...settings, online: !settings.online })}>
        <T>{settings.online ? "Online" : "Offline"}</T>
      </button>
      {!edit && <Link to="/provider/schedule"><T>Travel and daily limits</T></Link>}
    </div>
    {!settings.online && <small><T>New matches are paused. Existing bookings remain active.</T></small>}
    {edit ? <>
      <div className="tool-grid">
        {[["radiusKm","Travel radius (km)",200],["bufferMinutes","Travel buffer (minutes)",240],
          ["dailyLimit","Daily job limit",50]].map(([key,label,max]) =>
          <label key={key}><T>{label}</T>
            <input type="number" min="0" max={max} disabled={busy} value={settings[key]} onChange={e =>
              setData({ ...data, settings: { ...settings, [key]: e.target.value === "" ? "" : Number(e.target.value) } })} />
          </label>)}
      </div>
      <small><T>Zero disables a limit. Distance is measured from your public service pin. Daily limits use Dhaka time.</T></small>
      <div className="visit-actions"><button className="visit-primary" type="button" disabled={busy} onClick={() => save(settings)}><T>Save job preferences</T></button></div>
    </> : <>
      <div className="tool-grid">
        <div><T>Completion rate</T><b>{stats.jobs ? Math.round(stats.completion * 100) + "% (" + stats.completed + "/" + stats.jobs + ")" : "—"}</b></div>
        <div><T>Average time to quote</T><b>{stats.minutes == null ? "—" : Math.round(stats.minutes) + " min"}</b></div>
        <div><T>Customer rating</T><b>{stats.rating ? stats.rating.toFixed(1) + " / 5" : "—"}</b></div>
      </div>
      <small><T>Completion includes all closed jobs. Quote time starts when the customer posts.</T></small>
      <Link className="pro-progress" to="/provider/profile"><T>Profile completion</T>
        <progress aria-label="Profile completion" value={progress} max="100"/>{progress}% <ArrowRight size={16}/></Link>
      {!!missing.length && <div className="pro-missing"><T>Still to add</T>{missing.map(k => <span key={k}><T>{k}</T></span>)}</div>}
    </>}
    {message && <small className="pro-feedback" role={["Saved","Removed"].includes(message) ? "status" : "alert"}><T>{message}</T></small>}
  </section>;
}

const dayKey = date => new Date(+new Date(date) + 21600000).toISOString().slice(0,10);
export function Calendar({ holidays, days, periods }) {
  const [month, setMonth] = useState(() => dayKey(new Date()).slice(0,7));
  const [jobs, setJobs] = useState(null);
  const socket = useRealtimeSocket();
  useEffect(() => {
    let revision = 0;
    const load = async () => {
      const id = ++revision;
      try {
        const { bookings } = await getProviderBookings();
        if (revision === id) setJobs(bookings.filter(b => b.status !== "cancelled")
          .sort((a,b) => new Date(a.startTime) - new Date(b.startTime)));
      } catch { if (revision === id) setJobs(false); }
    };
    load();
    socket?.on("booking:updated", load);
    socket?.on("booking:created", load);
    return () => {
      revision++;
      socket?.off("booking:updated", load);
      socket?.off("booking:created", load);
    };
  }, [socket]);
  const [y,m] = month.split("-").map(Number);
  const dates = Array.from({ length: new Date(Date.UTC(y,m,0)).getUTCDate() }, (_,i) => month + "-" + String(i+1).padStart(2,"0"));
  const monthJobs = jobs && jobs.filter(b => dayKey(b.startTime).startsWith(month));
  const today = dayKey(new Date());
  return <section className="visit-panel pro-kit pro-calendar">
    <label className="pro-month"><strong className="pro-heading"><CalendarDays size={19}/><T>Booking calendar</T> · Dhaka</strong><input type="month" value={month} onChange={e => { if (e.target.value) setMonth(e.target.value); }} /></label>
    {jobs === false && <p role="alert"><T>Could not load bookings.</T></p>}
    <div className="pro-calendar-body"><div>
    <div className="work-calendar">
      {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d => <b key={d}>{d}</b>)}
      {dates.map((date,i) => {
        const day = new Date(date).getUTCDay();
        const off = holidays.includes(date) || !days.find(d => d.day === day)?.isWorking;
        const count = jobs && jobs.filter(b => dayKey(b.startTime) === date).length;
        const blocked = periods.some(p => p.startDate.slice(0,10) <= date && p.endDate.slice(0,10) >= date);
        return <div key={date} aria-current={date === today ? "date" : undefined} style={{ gridColumnStart: i ? undefined : day+1 }} className={off ? "closed-day" : ""}>
          {i+1}{!!count && <b>{count}</b>}{blocked && <span title="Unavailable period"> •</span>}
        </div>;
      })}
    </div>
    <small><T>Grey days are off. Dots mark unavailable periods. Numbers in red show bookings.</T></small>
    </div>
    <div className="pro-agenda">
    <strong><T>My Bookings</T>{monthJobs && " (" + monthJobs.length + ")"}</strong>
    {jobs === null && <div className="workspace-skeleton" role="status"><T>Loading…</T></div>}
    {monthJobs?.length === 0 && <p><T>No bookings this month.</T></p>}
    {monthJobs && monthJobs.map(b =>
      <Link key={b._id} to={"/provider/bookings/" + b._id}><small>{new Date(b.startTime).toLocaleString("en-GB",
        { timeZone:"Asia/Dhaka", dateStyle:"medium", timeStyle:"short" })}</small><strong>{b.jobTitle}</strong><span>{b.status.replaceAll("-"," ")}</span></Link>)}
    </div></div>
  </section>;
}

export function Templates({ form, apply }) {
  const [templates, setTemplates] = useState([]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get("/availability/templates").then(r => setTemplates(r.data.templates))
      .catch(() => setMessage("Could not load templates."));
  }, []);
  async function update(id) {
    setMessage("");
    setBusy(true);
    try {
      if (id) {
        await api.delete("/availability/templates/" + id);
        setTemplates(templates.filter(t => t._id !== id));
      } else {
        const { data } = await api.post("/availability/templates", {
          label: name, proposal: form.proposal, price: Number(form.price),
          estimatedDurationMinutes: Number(form.estimatedDurationMinutes), warrantyDays: Number(form.warrantyDays || 0),
        });
        setTemplates(data.templates);
        setName("");
      }
      setMessage(id ? "Removed" : "Saved");
    } catch (e) { setMessage(e.response?.data?.message || "Could not update templates."); }
    finally { setBusy(false); }
  }
  return <div className="visit-panel pro-kit pro-templates">
    <strong className="pro-heading"><Files size={19}/><T>Quote templates</T></strong>
    {templates.map(({ _id, label, price, proposal, estimatedDurationMinutes, warrantyDays }) =>
      <div className="visit-actions pro-template" key={_id}>
        <button type="button" onClick={() => apply({ price, proposal, estimatedDurationMinutes, warrantyDays })}>{label} · ৳{price}</button>
        <button type="button" disabled={busy} onClick={() => update(_id)}><T>Remove</T></button>
      </div>)}
    <div className="visit-actions">
      <label className="pro-template-name"><T>Template name</T><input value={name} maxLength={60} onChange={e => setName(e.target.value)} /></label>
      <button className="visit-primary" type="button" disabled={busy || !name.trim()} onClick={() => update()}><T>Save current quote as template</T></button>
    </div>
    {message && <small className="pro-feedback" role={["Saved","Removed"].includes(message) ? "status" : "alert"}><T>{message}</T></small>}
  </div>;
}

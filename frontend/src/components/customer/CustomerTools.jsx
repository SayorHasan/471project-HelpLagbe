import { Heart, MapPin, RotateCcw, TrendingUp, House, Building2, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { T } from "../../Language";
import api from "../../services/api";
import "./CustomerTools.css";

function usePreferences() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    api.get("/customer-tools").then(r => {
      if (active) setData({
        providers: Array.isArray(r.data?.providers) ? r.data.providers : [],
        addresses: r.data?.addresses ?? {},
      });
    }).catch(() => { if (active) setMessage("Could not load saved items."); });
    return () => { active = false; };
  }, []);
  async function update(path, next, value) {
    setMessage("");
    setBusy(true);
    try {
      await api.request({ url: "/customer-tools/" + path, method: value ? "put" : "delete", data: value });
      setData(next);
      setMessage(value ? "Saved" : "Removed");
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not update saved items.");
    } finally { setBusy(false); }
  }
  return { data, busy, update, message };
}

function Feedback({ message }) {
  if (!message) return null;
  return <small className="customer-feedback" role={["Saved","Removed"].includes(message) ? "status" : "alert"}><T>{message}</T></small>;
}

export function Favourite({ provider }) {
  const { data, busy, update, message } = usePreferences();
  if (!data || !provider?._id) return <Feedback message={message}/>;
  const saved = data.providers.some(p => p._id === provider._id);
  return <div className="visit-actions customer-favourite">
    <button type="button" disabled={busy} aria-pressed={saved} onClick={() =>
      update("providers/" + provider._id, { ...data, providers: saved ? data.providers.filter(p => p._id !== provider._id) : [...data.providers, provider] }, saved ? undefined : {})}>
      <T>{saved ? "♥ Remove favourite" : "♡ Save favourite"}</T>
    </button><Feedback message={message}/>
  </div>;
}

export function BookAgain({ booking }) {
  if (!booking.provider?._id) return null;
  const query = new URLSearchParams({
    provider: booking.provider._id, category: booking.jobCategory || "", area: booking.serviceArea || "",
  });
  return <Link className="customer-repeat" to={"/customer/requests/new?" + query}><RotateCcw size={16} aria-hidden="true"/><T>Book again</T></Link>;
}

const icons = { home: House, office: Building2, family: Users };
const slots = { home: "Home", office: "Office", family: "Family" };
export function SavedPlaces({ form, areas, apply }) {
  const { data, busy, update, message } = usePreferences();
  const [slot, setSlot] = useState("home");
  if (!data) return message ? <Feedback message={message}/> :
    <div role="status" className="workspace-skeleton"><T>Loading…</T></div>;
  function save() {
    const { address, area, customArea, coordinates } = form;
    const pin = { address, area, customArea, coordinates };
    update("addresses/" + slot, { ...data, addresses: { ...data.addresses, [slot]: pin } }, pin);
  }
  return <section className="visit-panel customer-kit">
    {!form && <>
      <strong className="customer-kit-heading"><Heart size={18}/><T>Favourite providers</T></strong>
      {!data.providers.length && <p><T>Save a favourite from a provider profile.</T></p>}
      {data.providers.map(p => <div key={p._id} className="visit-actions saved-professional">
        <Link to={"/professionals/" + p._id}>{p.name}</Link>
        <Link to={"/customer/requests/new?provider=" + p._id}><T>Request service</T></Link>
        <button type="button" disabled={busy} onClick={() => update("providers/" + p._id,
          { ...data, providers: data.providers.filter(item => item._id !== p._id) })}><T>Remove</T></button>
      </div>)}
    </>}
    <strong className="customer-kit-heading"><MapPin size={18}/><T>Saved addresses</T></strong>
    {Object.entries(data.addresses).map(([key, pin]) => {
      const Icon = icons[key] || MapPin;
      return pin && <div className="visit-actions saved-pin" key={key}>
      <Icon size={18} aria-hidden="true"/>
      <div><b><T>{slots[key]}</T> · {pin.customArea || pin.area}</b><p>{pin.address}</p></div>
      {form ? areas.includes(pin.area)
        ? <button type="button" onClick={() => apply(pin)}><T>Use address</T></button>
        : <small><T>Outside provider area</T></small>
        : <button type="button" disabled={busy} onClick={() => update("addresses/" + key,
          { ...data, addresses: { ...data.addresses, [key]: null } })}><T>Remove</T></button>}
    </div>;
    })}
    {form ? <div className="visit-actions save-pin">
      <select aria-label="Address label" value={slot} onChange={e => setSlot(e.target.value)}>
        {Object.entries(slots).map(([key, label]) => <option key={key} value={key}><T>{label}</T></option>)}
      </select>
      <button className="visit-primary" type="button" disabled={busy || !form.coordinates || !form.address.trim() || !form.area}
        onClick={save}><T>{data.addresses[slot] ? "Replace saved pin" : "Save current pin"}</T></button>
    </div> : !Object.values(data.addresses).some(Boolean) && <p><T>Save a map pin when you request a service.</T></p>}
    <Feedback message={message}/>
  </section>;
}

export function PriceRange({ category, area, apply }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!category || !area) return;
    const controller = new AbortController();
    api.get("/customer-tools/prices", { params: { category, area }, signal: controller.signal })
      .then(({ data }) => setResult({ category, area, range: data.range, estimate:data.estimate })).catch(() => {});
    return () => controller.abort();
  }, [category, area]);
  if (!result || result.area !== area || result.category !== category) return null;
  const {range,estimate} = result;
  if (!estimate) return apply ? <small><T>Not enough local prices yet. You can leave the budget blank.</T></small> : null;
  return <section className="feature-box">
    <strong><TrendingUp size={18}/> <T>Suggested budget</T> · ৳{estimate.amount.toLocaleString("en-BD")}</strong>
    <span>{category} · {area} · {estimate.count} <T>{range ? "recent completed jobs" : "listed per-job rates"}</T></span>
    {range && <span>৳{range.low.toLocaleString("en-BD")} – ৳{range.high.toLocaleString("en-BD")}</span>}
    <small><T>Local median per visit. Final price depends on the accepted quote.</T></small>
    {apply && <button type="button" onClick={()=>apply(estimate.amount)}><T>Use estimate</T></button>}
  </section>;
}

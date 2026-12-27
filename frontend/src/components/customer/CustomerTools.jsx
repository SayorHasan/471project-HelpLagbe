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
      if (active) setData(r.data);
    }).catch(() => { if (active) setMessage("Could not load saved items."); });
    return () => { active = false; };
  }, []);
  async function update(path, next, value) {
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

export function Favourite({ provider }) {
  const { data, busy, update, message } = usePreferences();
  if (!data || !provider?._id) return <small>{message}</small>;
  const saved = data.providers.some(p => p._id === provider._id);
  return <div className="visit-actions">
    <button type="button" disabled={busy} aria-pressed={saved} onClick={() =>
      update("providers/" + provider._id, { ...data, providers: saved ? [] : [provider] }, saved ? undefined : {})}>
      <T>{saved ? "♥ Remove favourite" : "♡ Save favourite"}</T>
    </button><small role="status"><T>{message}</T></small>
  </div>;
}

export function BookAgain({ booking }) {
  if (!booking.provider?._id) return null;
  const query = new URLSearchParams({
    provider: booking.provider._id, category: booking.jobCategory || "", area: booking.serviceArea || "",
  });
  return <Link to={"/customer/requests/new?" + query}><T>Book again</T></Link>;
}

const slots = { home: "Home", office: "Office", family: "Family" };
export function SavedPlaces({ form, areas, apply }) {
  const { data, busy, update, message } = usePreferences();
  const [slot, setSlot] = useState("home");
  if (!data) return <small role="status">{message}</small>;
  function save() {
    const { address, area, customArea, coordinates } = form;
    const pin = { address, area, customArea, coordinates };
    update("addresses/" + slot, { ...data, addresses: { ...data.addresses, [slot]: pin } }, pin);
  }
  return <section className="visit-panel">
    {!form && <>
      <strong><T>Favourite providers</T></strong>
      {!data.providers.length && <p><T>Save a favourite from a provider profile.</T></p>}
      {data.providers.map(p => <div key={p._id} className="visit-actions">
        <Link to={"/professionals/" + p._id}>{p.name}</Link>
        <Link to={"/customer/requests/new?provider=" + p._id}><T>Request service</T></Link>
        <button type="button" disabled={busy} onClick={() => update("providers/" + p._id,
          { ...data, providers: data.providers.filter(item => item._id !== p._id) })}><T>Remove</T></button>
      </div>)}
    </>}
    <strong><T>Saved addresses</T></strong>
    {Object.entries(data.addresses).map(([key, pin]) => pin && <div className="visit-actions" key={key}>
      <b><T>{slots[key]}</T></b> {pin.address} · {pin.customArea || pin.area}
      {form ? areas.includes(pin.area)
        ? <button type="button" onClick={() => apply(pin)}><T>Use address</T></button>
        : <small><T>Outside provider area</T></small>
        : <button type="button" disabled={busy} onClick={() => update("addresses/" + key,
          { ...data, addresses: { ...data.addresses, [key]: null } })}><T>Remove</T></button>}
    </div>)}
    {form ? <div className="visit-actions">
      <select aria-label="Address label" value={slot} onChange={e => setSlot(e.target.value)}>
        {Object.entries(slots).map(([key, label]) => <option key={key} value={key}><T>{label}</T></option>)}
      </select>
      <button type="button" disabled={busy || !form.coordinates || !form.address.trim() || !form.area}
        onClick={save}><T>{data.addresses[slot] ? "Replace saved pin" : "Save current pin"}</T></button>
    </div> : !Object.keys(data.addresses).length && <p><T>Save a map pin when you request a service.</T></p>}
    {message && <small role="status"><T>{message}</T></small>}
  </section>;
}

export function PriceRange({ category, area }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!category || !area) return;
    const controller = new AbortController();
    api.get("/customer-tools/prices", { params: { category, area }, signal: controller.signal })
      .then(({ data }) => setResult({ category, area, range: data.range })).catch(() => {});
    return () => controller.abort();
  }, [category, area]);
  if (!result?.range || result.area !== area || result.category !== category) return null;
  const { low, high, count } = result.range;
  return <p className="visit-panel"><strong>{category} · {area} · ৳{low} – ৳{high}</strong>
    <small>{count} <T>recent completed jobs</T></small></p>;
}

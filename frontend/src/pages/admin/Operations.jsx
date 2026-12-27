import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CircleMarker, MapContainer, TileLayer, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { areaCenters } from "../../utils/detectServiceArea";
import { loadCatalogue } from "../../services/catalogue";
import api from "../../services/api";
import { taka } from "../../components/workspaceFormat";
import { When } from "../../components/WorkspaceTools";
import "./operations.css";

function Ledger() {
  const [query,setQuery] = useState({ page:1, q:"" });
  const [rows,setRows] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    api.get("/operations/payments", { params:query, signal:controller.signal })
      .then(r => setRows(r.data)).catch(() => { if (!controller.signal.aborted) setRows(false); });
    return () => controller.abort();
  }, [query]);
  const [checking,setChecking] = useState(false);
  const [error,setError] = useState("");
  async function reconcile(e,id) {
    e.preventDefault();
    const { amount, reference } = e.currentTarget.elements;
    setChecking(true);
    setError("");
    try {
      const response = await api.post("/operations/payments/" + id + "/check", {
        amount:Number(amount.value), reference:reference.value,
      });
      setRows(current => current && ({ ...current, rows:current.rows.map(b =>
        b.id === id ? { ...b,statement:response.data.reason } : b) }));
    } catch (err) { setError(err.response?.data?.message || "Could not check statement."); }
    finally { setChecking(false); }
  }
  function change(next) { setRows(null); setQuery(next); }
  return <details className="ops-box">
    <summary>Payment reconciliation</summary>
    <p>Compare recorded amounts and payment references against your gateway statement. Matched means the booking records agree.</p>
    <form onSubmit={e => { e.preventDefault(); change({ q:e.currentTarget.elements.reference.value, page:1 }); }}>
      <input name="reference" placeholder="Booking ID or payment reference" maxLength={120} /><button>Search</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {!rows ? <p>{rows === false ? "Could not load payments." : "Loading payments…"}</p> :
      <>
        {!rows.rows.length && <p>No matching payments. Try the full booking ID.</p>}
        {rows.rows.map(b => <article key={b.id}>
          <strong>{b.check} · {b.job} · {b.method}</strong>
          <p>Agreed {taka(b.agreed)} · Received {b.paid == null ? "—" : taka(b.paid)} · Refund {b.refund || "—"} · Payout {b.payout || "—"}</p>
          <p>{b.id} · {b.reference || "No gateway reference"}</p><When value={b.at} />
          {b.method !== "cash" && b.check !== "Pending" && <details>
            <summary>{b.statement || "Check against statement"}</summary>
            <form onSubmit={e => reconcile(e,b.id)}>
              <input required name="reference" placeholder="Statement transaction ID" maxLength={120} />
              <input required name="amount" type="number" min="0" step=".01" placeholder="Statement amount (BDT)" />
              <button disabled={checking}>Compare and log result</button>
            </form>
          </details>}
        </article>)}
        <button disabled={query.page === 1} onClick={() => change({ ...query,page:query.page-1 })}>Previous</button>
        <button disabled={!rows.more} onClick={() => change({ ...query,page:query.page+1 })}>Next</button>
      </>}
  </details>;
}

export default function Operations() {
  const [days,setDays] = useState(30);
  const [revision,reload] = useState(0);
  const [data,setData] = useState(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api.get("/operations/dashboard", { params:{ days }, signal:controller.signal })
      .then(r => setData(r.data)).catch(() => { if (!controller.signal.aborted) setData(false); });
    return () => controller.abort();
  }, [days,revision]);
  async function save(path,body,question) {
    if (!window.confirm(question)) return;
    setBusy(true);
    try {
      await api.patch("/operations/" + path,body);
      setMessage("Saved successfully.");
      reload(v => v+1);
      await loadCatalogue();
    } catch (e) { setMessage(e.response?.data?.message || "Could not save. Refresh and try again."); }
    finally { setBusy(false); }
  }
  if (!data) return data === false ? <button onClick={() => reload(v => v+1)}>Retry operations dashboard</button> :
    <div className="workspace-skeleton" role="status">Loading operations…</div>;
  const { money,demand,coverage,popular,growth,cancellations,config,appeals,deadlines,flags } = data;
  const count = (rows,key) => rows.find(r => r._id === key)?.count || 0;
  const controls = (kind,value,archive=false) => save("controls",{kind,value,archive,version:config.version},
    (archive ? "Archive " : value ? "Publish " : "Clear ") + (value || "the announcement") + "?");
  return <section className="ops">
    <div className="ops-box">
      <label>Business performance <select value={days} onChange={e => { setData(null); setDays(Number(e.target.value)); }}>
        {[7,30,90].map(n => <option value={n} key={n}>Last {n} days</option>)}</select></label>
      <div className="ops-grid">{[
        ["Payments received",taka(money.gross)], ["After refunds",taka((money.gross||0)-(money.refunded||0))],
        ["Platform commissions",taka(money.commission)], ["New customers",count(growth,"customer")],
        ["New providers",count(growth,"provider")], ["Cancellations",cancellations.reduce((n,r)=>n+r.count,0)],
      ].map(([label,value]) => <div key={label}>{label}<b>{value}</b></div>)}</div>
      <small>Financial figures cover payments received in this period and their recorded refunds and commissions.</small>
    </div>
    <div className="ops-box">
      <h3>Dhaka service demand</h3>
      <MapContainer center={[23.787,90.4]} zoom={11} scrollWheelZoom={false} style={{height:300,borderRadius:12,zIndex:0}}>
        <TileLayer attribution="© OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {demand.filter(r => Array.isArray(areaCenters[r._id])).map(r => <CircleMarker key={r._id} center={areaCenters[r._id]}
          pathOptions={{ color:count(coverage,r._id) ? "#076975" : "#bf1043", fillOpacity:0.55 }} radius={Math.min(30,5+Math.sqrt(r.count)*3)}>
          <Tooltip>{r._id} · {r.count} requests · {count(coverage,r._id)} approved providers</Tooltip>
        </CircleMarker>)}
      </MapContainer>
      <small>Approximate area centres. Red indicates no approved providers. All areas are listed below.</small>
      <div className="ops-grid">
        {[["Requests / approved pros",demand],["Popular services",popular],["Daily cancellations",cancellations]].map(([label,rows]) =>
          <div key={label}><strong>{label}</strong>{!rows.length && <p>No activity for this period.</p>}
            {rows.map(r => <p key={r._id}>{r._id || "Unspecified"} · {r.count}{rows === demand && " / " + count(coverage,r._id)}</p>)}</div>)}
      </div>
    </div>
    <div className="ops-box">
      <h3>Support and trust</h3>
      <p><Link to="/admin/providers">Verification queue</Link> · <Link to="/admin/complaints">Complaint cases</Link> · <Link to="/admin/users">Account actions</Link> · <Link to="/admin/finance">Refunds and withdrawals</Link></p>
      <strong>Next complaint deadlines</strong>
      {!deadlines.length && <p>No open complaints.</p>}
      {deadlines.map(c => <p key={c._id}>{c.subject} · <When value={c.slaDueAt} /></p>)}
      <strong>Review signals · 3 or more cancellations by one account</strong>
      {!flags.length && <p>No repeated cancellations in this period.</p>}
      {flags.map(f => <p key={f._id}>{f.name} · {f.count} cancellations · {f._id}</p>)}
      <strong>Suspension appeals</strong>
      {!appeals.length && <p>No appeals awaiting a decision.</p>}
      {appeals.map(a => <article key={a._id}><b>{a.name}</b> · <When value={a.appeal.submittedAt} />
        <p>{a.appeal.message}</p><form onSubmit={e => {
          e.preventDefault();
          const approve = e.nativeEvent.submitter.value === "approve";
          save("appeals/"+a._id,{approve,reason:e.currentTarget.elements.reason.value},approve ? "Restore provider access?" : "Decline appeal?");
        }}>
          <input required name="reason" minLength={10} maxLength={500} placeholder="Decision reason" />
          <button disabled={busy} value="decline">Decline</button><button disabled={busy} value="approve">Restore access</button>
        </form></article>)}
    </div>
    <Ledger />
    <details className="ops-box">
      <summary>Service catalogue and announcements</summary>
      <form key={config.version} onSubmit={e => { e.preventDefault(); controls("announcement",e.currentTarget.elements.notice.value); }}>
        <textarea name="notice" aria-label="Workspace announcement" defaultValue={config.announcement} maxLength={500} placeholder="Workspace announcement" />
        <button disabled={busy}>Publish or clear</button>
      </form>
      {["areas","categories"].map(kind => {
        const archived = kind === "areas" ? config.archivedAreas : config.archivedCategories;
        return <div key={kind}><h4>Service {kind}</h4>
          {config[kind].map(name => <button key={name} disabled={busy} onClick={() => controls(kind,name,!archived.includes(name))}>
            {name} · {archived.includes(name) ? "Restore" : "Archive"}</button>)}
          <form onSubmit={e => { e.preventDefault(); controls(kind,e.currentTarget.elements.option.value); }}>
            <input name="option" placeholder={"Add to " + kind} maxLength={60} required /><button disabled={busy}>Add</button>
          </form></div>;
      })}
    </details>
    {message && <p role="status">{message}</p>}
  </section>;
}

import { useAuth } from "../../context/useAuth";
import { hasAccess, adminPage } from "../../utils/adminAccess";
import { useEffect, useState } from "react";
import { ArrowRight, CircleDollarSign, ShieldCheck, MessageSquareWarning, UserRoundCog, Wallet,
  ChartNoAxesColumn, MapPin, Settings2, Landmark, CalendarDays, ScrollText } from "lucide-react";
import { T } from "../../Language";
import { Outcomes } from "../Matches";
import { Link } from "react-router-dom";
import { CircleMarker, MapContainer, TileLayer, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { areaCenters } from "../../utils/detectServiceArea";
import { loadCatalogue } from "../../services/catalogue";
import api from "../../services/api";
import { taka } from "../../components/workspaceFormat";
import { When } from "../../components/WorkspaceTools";
import "./operations.css";

const suspensionCategoryLabels = {
  policy_violation: "Policy violation",
  safety_concern: "Safety concern",
  fraud_or_misrepresentation: "Fraud or misrepresentation",
  repeated_complaints: "Repeated complaints",
  other: "Other",
};

function Ledger({ refreshVersion }) {
  const [query,setQuery] = useState({ page:1, q:"" });
  const [rows,setRows] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    api.get("/operations/payments", { params:query, signal:controller.signal })
      .then(r => setRows(r.data)).catch(() => { if (!controller.signal.aborted) setRows(false); });
    return () => controller.abort();
  }, [query,refreshVersion]);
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
    <summary><Landmark size={19} /> <T>Payment reconciliation</T></summary>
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

export default function Operations({ refreshVersion, pending }) {
  const { user } = useAuth();
  const [days,setDays] = useState(30);
  const [revision,reload] = useState(0);
  const [data,setData] = useState(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api.get("/operations/dashboard", { params:{ days }, signal:controller.signal })
      .then(r => setData({ ...r.data, period:days })).catch(() => { if (!controller.signal.aborted) setData(false); });
    return () => controller.abort();
  }, [days,revision,refreshVersion]);
  async function save(path,body,question) {
    if (!window.confirm(question)) return;
    setBusy(true);
    try {
      await api.patch("/operations/" + path,body);
      setMessage("Changes saved.");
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
  const total = rows => rows.reduce((sum,r) => sum+r.count,0);
  const queues = [
    ["Needs Attention", "attention", MessageSquareWarning, "Review open queues"],
    ["Provider verification", "providers", ShieldCheck, pending == null ? "Applications" : pending+" pending"],
    ["Complaint cases", "complaints", ScrollText, deadlines.length ? "Review deadlines" : "No open cases"],
    ["Account actions", "users", UserRoundCog, appeals.length ? "Review appeals" : "Users"],
    ["Refunds and withdrawals", "finance", Wallet, "Finance"],
    ["Unmatched requests", "unmatched", MapPin, "Waiting for quotes"],
    ["Audit log", "audit-logs", ScrollText, "History"],
  ];

  const shortcuts = queues.filter(([,path]) => adminPage(user, "/admin/" + path));
  const demandPanels = <>
    <div className="ma-split">
      <section className="ma-card">
        <div className="ma-title"><h2><MapPin size={19}/> <T>Dhaka service demand</T></h2>
          <span className="ma-pill">{total(demand)} requests</span></div>
      <MapContainer center={[23.787,90.4]} zoom={11} scrollWheelZoom={false} style={{height:300,borderRadius:12,zIndex:0}}>
        <TileLayer attribution="© OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {demand.filter(r => Array.isArray(areaCenters[r._id])).map(r => <CircleMarker key={r._id} center={areaCenters[r._id]}
          pathOptions={{ color:count(coverage,r._id) ? "#076975" : "#bf1043", fillOpacity:0.55 }} radius={Math.min(30,5+Math.sqrt(r.count)*3)}>
          <Tooltip>{r._id} · {r.count} requests · {count(coverage,r._id)} approved providers</Tooltip>
        </CircleMarker>)}
      </MapContainer>
        <div className="ma-legend"><span>Approved providers</span><span>No approved providers</span></div>
        <small>Circles show requests near each area centre. See the table for all areas.</small>
      </section>
      <section className="ma-card">
        <h2><ChartNoAxesColumn size={19}/> <T>Popular services</T></h2>
        <p>Requests in the last {data.period} days</p>
        <div className="ma-scroll">
          {popular.map(row => <div key={row._id} className="ma-rank">
            <span>{row._id || "Unspecified"}</span><b>{row.count}</b>
            <progress value={row.count} max={popular[0].count} />
          </div>)}
          {!popular.length && <p className="ma-empty">No service requests during this period.</p>}
        </div>
      </section>
    </div>
    <div className="ma-split">
      <section className="ma-card">
        <h2><T>Area coverage</T></h2>
        <div className="ma-scroll">
          <table><thead><tr><th>Area</th><th>Requests</th><th>Approved pros</th></tr></thead>
            <tbody>{demand.map(row => <tr key={row._id}><td>{row._id || "Unspecified"}</td>
              <td>{row.count}</td><td>{count(coverage,row._id) || <span className="ma-warn">0</span>}</td></tr>)}</tbody>
          </table>
          {!demand.length && <p className="ma-empty">No demand recorded yet.</p>}
        </div>
      </section>
      <section className="ma-card">
        <h2><T>Daily cancellations</T></h2>
        <div className="ma-scroll">
          {[...cancellations].reverse().map(row => <div key={row._id} className="ma-day">
            <span>{row._id}</span><progress value={row.count} max={Math.max(...cancellations.map(r=>r.count))}/><b>{row.count}</b></div>)}
          {!cancellations.length && <p className="ma-empty">No cancellations during this period.</p>}
        </div>
      </section>
    </div>
  </>;
  const support = <>
{hasAccess(user,"cases") && <>
    <h2 className="ma-section"><T>Support and trust</T></h2>
    <div className="ma-split">
      <section className="ma-card">
        <div className="ma-title"><h3><T>Complaint deadlines</T></h3><Link to="/admin/complaints">All cases →</Link></div>
        {!deadlines.length && <p className="ma-empty">No open complaints.</p>}
        {deadlines.map(c => <article key={c._id}><b>{c.subject}</b><When value={c.slaDueAt} /></article>)}
      </section>
      <section className="ma-card">
        <h3><T>Accounts to review</T></h3><small>Three or more cancellations in the selected period.</small>
        {!flags.length && <p className="ma-empty">No accounts flagged.</p>}
        {flags.map(f => <article key={f._id}><Link to={"/admin/people/" + f._id}>{f.name} · {f.count} cancellations →</Link><small>{f._id}</small></article>)}
      </section>
    </div>
</>}
{hasAccess(user,"providers") && <>
    <section className="ma-card">
      <div className="ma-title"><h3><T>Suspension appeals</T></h3><span className="ma-pill">{appeals.length} listed</span></div>
      {!appeals.length && <p>No appeals awaiting a decision.</p>}
      {appeals.map(a => <article key={a._id}>
        <Link to={"/admin/people/" + a._id}>{a.name} · {a.role === "provider" ? <T>Provider</T> : <T>Customer</T>} →</Link>
        <p>{a.email} · <When value={a.appeal.submittedAt} /></p>
        <p><strong><T>Suspension category</T>:</strong> <T>{suspensionCategoryLabels[a.appeal.suspensionReasonCode] || a.appeal.suspensionReasonCode || "Other"}</T></p>
        <p><strong><T>Suspension reason</T>:</strong> {a.appeal.suspensionReason || "No reason recorded."}</p>
        <p><strong><T>Why access should be restored</T>:</strong> {a.appeal.message}</p>
        <form onSubmit={e => {
          e.preventDefault();
          if (!e.nativeEvent.submitter) return;
          const approve = e.nativeEvent.submitter.value === "approve";
          save("appeals/"+a._id,{approve,reason:e.currentTarget.elements.reason.value},approve ? "Restore provider access?" : "Decline appeal?");
        }}>
          <input required name="reason" minLength={10} maxLength={500} placeholder="Decision reason" />
          <button disabled={busy} value="decline">Decline</button><button disabled={busy} value="approve">Restore access</button>
        </form></article>)}
    </section>
</>}
  </>;
  const tools = <>
{(hasAccess(user,"finance") || hasAccess(user,"matching")) && <>
    <h2 className="ma-section"><T>Reports and settings</T></h2>
</>}
    {hasAccess(user,"finance") && <Ledger refreshVersion={refreshVersion} />}
    {hasAccess(user,"matching") && <Outcomes key={refreshVersion} />}
{config && <>
    <details className="ops-box">
      <summary><Settings2 size={19}/> <T>Service catalogue and announcements</T></summary>
      <h3><T>Workspace announcement</T></h3>
      <form key={config.version} onSubmit={e => { e.preventDefault(); controls("announcement",e.currentTarget.elements.notice.value); }}>
        <textarea name="notice" aria-label="Workspace announcement" defaultValue={config.announcement} maxLength={500} placeholder="Workspace announcement" />
        <button disabled={busy}>Publish or clear</button>
      </form>
      <div className="ma-catalogue">{["areas","categories"].map(kind => {
        const archived = kind === "areas" ? config.archivedAreas : config.archivedCategories;
        return <div key={kind}><h4>Service {kind}</h4>
          {config[kind].map(name => <button key={name} className={archived.includes(name) ? "is-archived" : ""} disabled={busy} onClick={() => controls(kind,name,!archived.includes(name))}>
            {name} · {archived.includes(name) ? "Restore" : "Archive"}</button>)}
          <form onSubmit={e => { e.preventDefault(); controls(kind,e.currentTarget.elements.option.value); }}>
            <input name="option" placeholder={"Add to " + kind} maxLength={60} required /><button disabled={busy}>Add</button>
          </form></div>;
      })}</div>
    </details>
</>}
  </>;

  return <section className="ops">
    <div className="ma-split ma-performance">
      <section className="ma-card">
        <div className="ma-title">
          <h2><T>Business performance</T></h2>
          <label className="ma-period"><CalendarDays size={15} />
            <select aria-label="Reporting period" value={days} onChange={e => setDays(Number(e.target.value))}>
              {[7,30,90].map(n => <option key={n} value={n}>Last {n} days</option>)}
            </select>
          </label>
        </div>
{money && <>
        <div className="ma-money" aria-busy={data.period !== days}>
          <span><CircleDollarSign size={17} /> <T>Payments received</T></span>
          <strong>{taka(money.gross)}</strong>
          <div><span><T>After refunds</T><b>{taka((money.gross||0)-(money.refunded||0))}</b></span>
            <span><T>Platform commissions</T><b>{taka(money.commission)}</b></span></div>
        </div>
</>}
        <div className="ma-growth">
          {[[count(growth,"customer"),"New customers"],[count(growth,"provider"),"New providers"],
            [total(cancellations),"Cancellations"]].map(([n,label]) =>
              <div key={label}><b>{n.toLocaleString("en-BD")}</b><T>{label}</T></div>)}
        </div>
{money && <>
        <small>Refunds and commissions apply to payments received in this period.</small>
</>}
      </section>
      <section className="ma-card ma-queue">
        <h2><T>Admin shortcuts</T></h2>
        {shortcuts.map(([name,path,Icon,note]) => <Link key={path} to={"/admin/"+path}>
          <span className="ma-icon"><Icon size={18}/></span>
          <span><T>{name}</T><small><T>{note}</T></small></span><ArrowRight size={16}/>
        </Link>)}
      </section>
    </div>
    {user.adminLevel === "support" && support}
    {user.adminLevel === "finance" && tools}
    {demandPanels}
    {user.adminLevel !== "support" && support}
    {user.adminLevel !== "finance" && tools}
    {message && <div className="ma-feedback" role="status">{message}<button onClick={() => setMessage("")}>Dismiss</button></div>}
  </section>;
}

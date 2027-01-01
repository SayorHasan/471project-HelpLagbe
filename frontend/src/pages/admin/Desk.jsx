import { T } from "../../Language";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, Search, Download, AlertCircle } from "lucide-react";
import api from "../../services/api";
import { getImageLink } from "../../services/profileService";
import { useAuth } from "../../context/useAuth";
import { hasAccess } from "../../utils/adminAccess";
import { taka } from "../../components/workspaceFormat";
import { When } from "../../components/WorkspaceTools";
import "./dashboard.css";
import "./desk.css";

const queues = {
  overdue:"Overdue complaints", verification:"Pending verification", unmatched:"Unmatched requests",
  discrepancies:"Payment discrepancies", refunds:"Open refunds", withdrawals:"Pending withdrawals",
  appeals:"Suspension appeals", flagged:"Repeated cancellations",
};
const root = "/admin/desk";
const person = id => "/admin/people/"+id;
const jobPath = id => "/admin/jobs/"+id;
const queuePath = key => key === "unmatched" ? "/admin/unmatched" : "/admin/attention?kind="+key;

function Resource({ path, children }) {
  const [data,setData] = useState();
  const [error,setError] = useState("");
  const [retry,reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get(root+path,{signal:controller.signal}).then(response => setData(response.data))
      .catch(e => { if (!controller.signal.aborted) setError(e.response?.data?.message || "Could not load this record."); });
    return () => controller.abort();
  },[path,retry]);
  if (error) return <div role="alert">{error} <button onClick={() => { setError(""); reload(v=>v+1); }}>Retry</button></div>;
  return data ? children(data,()=>reload(v=>v+1)) : <div role="status" className="workspace-skeleton">Loading records…</div>;
}

export function SearchBox() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const label = ["Booking ID or service",hasAccess(user,"users") && "name, email, phone",hasAccess(user,"finance") && "transaction ID"].filter(Boolean).join(", ");
  return <div className="desk-search">
    <form role="search" onSubmit={e=>{
      e.preventDefault();
      const term = e.currentTarget.elements.q.value.trim();
      if (term.length>=2) navigate("/admin/search?q="+encodeURIComponent(term));
    }}>
      <Search size={18}/><input type="search" name="q" required minLength={2} maxLength={100}
        defaultValue={params.get("q") || ""} placeholder={label} aria-label={label}/>
      <button><T>Search</T></button>
    </form>
    {hasAccess(user,"reports") && <Link to="/admin/reports"><Download size={16}/> <T>Business reports</T></Link>}
  </div>;
}

export function Attention() {
  const { workspaceVersion } = useAuth();
  const [onlyOpen, setOnlyOpen] = useState(false);
  return <Resource key={workspaceVersion} path="/attention">{({counts}) => {
    const entries = Object.entries(counts).sort(([,a],[,b]) => Number(b > 0) - Number(a > 0));
    const visible = onlyOpen ? entries.filter(([,n]) => n > 0) : entries;
    return <section className="ma-card">
      <div className="ma-title">
        <h2><AlertCircle size={18}/><T>Needs attention</T></h2>
        <button type="button" className="queue-filter" aria-pressed={onlyOpen}
          onClick={() => setOnlyOpen(value => !value)}><T>Hide empty queues</T></button>
      </div>
      <div className="desk-counts">{visible.map(([key,n]) =>
        <Link key={key} to={queuePath(key)}><b className={n ? "desk-count" : ""}>{n}</b>
          <T>{queues[key]}</T><ArrowRight size={14}/></Link>)}</div>
      {!visible.length && <p role="status"><T>No items need your attention.</T></p>}
    </section>;
  }}</Resource>;
}

function Group({ title, items, children }) {
  return <section className="ma-card"><h2>{title}</h2>
    {!items.length ? <p>No records on this page.</p> : items.map((item,i)=><div className="desk-row" key={item._id || i}>{children(item)}</div>)}
  </section>;
}

function Job({ item }) {
  return <><Link to={jobPath(item._id)}>{item.jobTitle || item.jobCategory || "Booking"} · {item._id}</Link>
    <span>{item.status} · {taka(item.agreedPrice)} · {item.paymentStatus || "unpaid"} {item.paymentMethod}</span>
    {item.paymentPaidAt && <div>Paid {taka(item.paymentAmount)} · <When value={item.paymentPaidAt}/></div>}
    {item.refund?.status && <span>Refund · {item.refund.status}</span>}
    <When value={item.startTime}/></>;
}

function Request({ item }) {
  return <>
    <strong>{item.urgent && "Urgent · "}{item.title || item.category} · {item.area}</strong>
    <span>{item.requestId || item._id} · {item.targetProvider ? "Direct" : "Public"} · {item.status || "active"}</span>
    {item.createdAt && <div>Posted <When value={item.createdAt}/></div>}
    <div>Requested time <When value={item.preferredStart}/></div>
    <Link to={person(item.customer)}>View customer →</Link>
    {item.targetProvider && <Link to={person(item.targetProvider)}>View requested provider →</Link>}
    {item.booking && <Link to={jobPath(item.booking)}>Investigate booking →</Link>}
  </>;
}

function Case({ item }) {
  return <><strong>{item.subject} · {item.status}</strong>
    <p>{item.description}</p><When value={item.createdAt}/>
    {item.slaDueAt && <div>Deadline <When value={item.slaDueAt}/></div>}
    {item.booking && <Link to={jobPath(item.booking)}>Inspect related booking →</Link>}
    <Link to={"/admin/complaints?complaintId="+item._id}>Open complaint →</Link></>;
}

function Results({ data }) {
  const { user } = useAuth();
  const list = hasAccess(user,"users");
  if (![data.users,data.jobs,data.requests,data.complaints].some(a=>a.length)) return <p>No matches. Try a name or a full ID.</p>;
  return <>
    {list && <Group title="Accounts" items={data.users}>{u=><><Link to={person(u._id)}>{u.name} · {u.role}</Link><span>{u.email} · {u.phone}</span></>}</Group>}
    <Group title="Bookings and payments" items={data.jobs}>{item=><Job item={item}/>}</Group>
    {list && <Group title="Service requests" items={data.requests}>{item=><Request item={item}/>}</Group>}
    {list && <Group title="Complaints" items={data.complaints}>{item=><Case item={item}/>}</Group>}
  </>;
}

function Access({ account,reload }) {
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  async function update(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    if (!window.confirm("Change access and sign this administrator out?")) return;
    setBusy(true);
    try {
      await api.patch(root+"/users/"+account._id+"/access",body);
      setMessage("Permissions updated. The administrator must sign in again.");
      form.reset();
      reload();
    } catch (err) { setMessage(err.response?.data?.message || "Could not change permissions."); }
    finally { setBusy(false); }
  }
  return <section className="ma-card"><h2>Admin permissions</h2>
    <p>Support handles investigations and complaints. Operations also manages provider verification and suspensions. Finance handles payments. Super admins have all permissions.</p>
    <form className="desk-actions" onSubmit={update} key={account.adminLevel}>
      <select aria-label="Access level" name="level" defaultValue={account.adminLevel || "super"}>
        {["support","operations","finance","super"].map(level=><option key={level}>{level}</option>)}
      </select>
      <input aria-label="Reason" name="reason" minLength={5} maxLength={500} required placeholder="Reason for changing permissions"/>
      <button disabled={busy}>Save permissions</button>
    </form><p role="status">{message}</p>
  </section>;
}

function Profile({data,reload}) {
  const { user } = useAuth();
  const { user:u,totals:t } = data;
  return <>
    <section className="ma-card"><h2>{u.name} · {u.role === "admin" ? (u.adminLevel || "super")+" admin" : u.role}</h2>
      <p>{u.email} · {u.phone || "No phone"} · {u.isActive ? "Active" : "Suspended"} · {u.emailVerified === false ? "Email pending" : "Email verified"}</p>
      <small>{u._id} · Joined <When value={u.createdAt}/></small>
      {u.role==="provider" && <p>{u.providerVerification} · {u.serviceCategories?.join(", ")} · {u.serviceAreas?.join(", ")}</p>}
      <strong>{t.count || 0} bookings · {t.completed || 0} completed · {taka(t.paid)} paid after refunds</strong>
    </section>
    {u.role==="admin" && user.id!==u._id && hasAccess(user,"roles") && <Access account={u} reload={reload}/>}
    <div className="desk-columns">
      <Group title="Bookings and payments" items={data.jobs}>{item=><Job item={item}/>}</Group>
      <Group title="Complaints" items={data.complaints}>{item=><><small>{item.complainant===u._id?"Filed by account":"Filed against account"}</small><Case item={item}/></>}</Group>
      <Group title="Reviews" items={data.reviews}>{r=><><Link to={jobPath(r.booking)}>{r.by} review · {r.rating}/5</Link><p>{r.comment}</p><When value={r.createdAt}/></>}</Group>
      <Group title="Account history" items={[...(u.lifecycleHistory || [])].reverse()}>{r=><><b>{r.action.replaceAll("_"," ")}</b><p>{r.reason}</p><When value={r.createdAt}/></>}</Group>
    </div>
  </>;
}

function Investigation({data}) {
  const { user } = useAuth();
  const {job:j,request,offers,timeline,complaints} = data;
  const people = hasAccess(user,"users");
  return <>
    <section className="ma-card">
      <h2>{j.jobTitle || "Service booking"} · {j.status}</h2><small>{j._id} · {request?.requestId}</small>
      <p>{j.jobDescription} {j.serviceArea}</p>
      {["customer","provider"].map(role=><div key={role}>{role} · {people && j[role] ?
        <Link to={person(j[role]._id)}>{j[role].name}</Link> : j[role]?.name || "Unavailable"}</div>)}
      <div>Scheduled <When value={j.startTime}/> to <When value={j.endTime}/></div>
      {j.reschedule && <p>Latest proposal · {j.reschedule.status} <When value={j.reschedule.startTime}/></p>}
      {j.warrantyUntil && <p>Warranty through <When value={j.warrantyUntil}/></p>}
    </section>
    <div className="desk-columns">
      <section className="ma-card"><h2>Booking timeline</h2>
        <ol className="desk-timeline">{timeline.map((event,i)=><li key={i}>
          <b>{event.title.replaceAll("-"," ")}</b><p>{event.detail}</p><When value={event.at}/>
        </li>)}</ol>
      </section>
      <div className="desk-stack">
        <section className="ma-card"><h2>Payment record</h2>
          <strong>{taka(j.agreedPrice)} agreed · {j.paymentStatus} {j.paymentMethod}</strong>
          {j.paymentStatus==="paid" && <span>Received {taka(j.paymentAmount ?? j.agreedPrice)}</span>}
          <p>{j.localTransaction || j.stripePaymentIntentId || j.stripeCheckoutSessionId}</p>
          {j.refund && <p>Refund · {j.refund.status} {j.refund.reference}</p>}
          {j.payout && <p>Withdrawal · {j.payout.status} {j.payout.reference} · Commission {taka(j.payout.commission)}</p>}
          {hasAccess(user,"finance") && <Link to="/admin/finance">Refunds and withdrawals →</Link>}
        </section>
        <Group title="Quotations" items={offers}>{q=><><b>{q.provider?.name} · {taka(q.price)} · {q.status}</b><p>{q.proposal}</p></>}</Group>
        {people && <><section className="ma-card"><h2>Service evidence</h2>
          <p>{j.completionNotes || "No completion notes yet."}</p>
          {[["Reference",request?.referenceImages],["Before",j.beforeImages],["After",j.afterImages]].map(([label,images])=>
            <div className="desk-photos" key={label}>{label} · {images?.length || 0}
              {images?.map((src,i)=><a key={i} href={getImageLink(src)} target="_blank" rel="noreferrer">
                <img src={getImageLink(src)} loading="lazy" alt={label+" photo "+(i+1)} /></a>)}</div>)}
        </section>
        <Group title="Complaints" items={complaints}>{item=><Case item={item}/>}</Group></>}
      </div>
    </div>
  </>;
}

function AttentionList({kind,rows}) {
  const next = { verification:"providers",overdue:"complaints",flagged:"users",appeals:"dashboard",
    withdrawals:"finance",refunds:"finance",discrepancies:"dashboard" };
  return <>
    {next[kind] && <Link to={"/admin/"+next[kind]}>Open {next[kind]} →</Link>}
    {kind==="flagged" && <p>Accounts with three or more cancellations in the past 30 days. Review each case before taking action.</p>}
    {kind==="unmatched" && <p>Open requests with a future appointment and no quotations. Earliest appointments appear first.</p>}
    <Group title={queues[kind]} items={rows}>{item=>{
      if(kind==="unmatched") return <Request item={item}/>;
      if(kind==="overdue") return <Case item={item}/>;
      if(kind==="appeals") {
        const suspension = item.lastSuspension?.action === "suspended" ? item.lastSuspension : null;
        const category = item.appeal?.suspensionReasonCode || suspension?.reasonCode || "other";
        const reason = item.appeal?.suspensionReason || suspension?.reason || "No reason recorded.";
        return <>
          <Link to={person(item._id)}>{item.name} · {item.role === "provider" ? <T>Provider</T> : <T>Customer</T>}</Link>
          <span>{item.email} · {category.replaceAll("_"," ")}</span>
          <p><b><T>Suspension reason</T>:</b> {reason}</p>
          <p><b><T>Appeal</T>:</b> {item.appeal?.message}</p>
          <When value={item.appeal?.submittedAt}/>
        </>;
      }
      if(["verification","flagged"].includes(kind)) return <>
        <Link to={person(item._id)}>{item.name || item._id}</Link>
        <p>{item.count ? item.count+" cancellations" : item.email}</p><When value={item.appeal?.submittedAt || item.createdAt}/>
      </>;
      return <><Link to={jobPath(item._id)}>{item.jobTitle || "Booking"} · {item._id}</Link>
        <p>{taka(item.agreedPrice)} · {item.paymentMethod} · {item.refund?.status || item.paymentStatus}</p>
        <When value={item.updatedAt}/></>;
    }}</Group>
  </>;
}

function Reports({ rows }) {
  const [error,setError] = useState("");
  if (!rows.length) return <p role="status"><T>No records in this period.</T></p>;
  const columns = Object.keys(rows[0]);
  const labels = columns.map(key => key[0].toUpperCase()+key.slice(1));
  const values = rows.map(row=>columns.map(c=>typeof row[c]==="number"?Number(row[c].toFixed(2)):row[c]));
  const totals = columns.map((_,i)=>i ? Number(values.reduce((n,row)=>n+row[i],0).toFixed(2)) : "Total");
  const filename = "HelpLagbe-"+rows[0].date+"-"+rows.at(-1).date;
  function csv() {
    const blob = new Blob([[labels,...values,totals].map(row=>row.join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
    const link = document.createElement("a");
    link.href=URL.createObjectURL(blob);
    link.download=filename+".csv";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  async function pdf() {
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({orientation:"landscape",unit:"pt"});
      let y = 0;
      for(const row of [...values,totals]) {
        if(!y || y>550) {
          if(y) doc.addPage();
          doc.setFontSize(17).setTextColor(20,32,52).text("HelpLagbe   /   Business report",30,38);
          doc.setFontSize(10).text(rows[0].date+" to "+rows.at(-1).date+"   |   Dhaka time   |   BDT   |   Page "+doc.getNumberOfPages(),30,59);
          doc.setFillColor(235,241,246).rect(25,71,790,24,"F");
          labels.forEach((label,i)=>doc.text(label,31+i*87,87));
          y=112;
        }
        if (row===totals) doc.setFont("helvetica","bold");
        row.forEach((value,i)=>doc.text(String(value),31+i*87,y,{maxWidth:85}));
        y+=18;
      }
      doc.save(filename+".pdf");
    } catch { setError("PDF could not be generated. Try CSV or retry."); }
  }
  return <section className="ma-card">
    <div className="ma-title"><h2>Daily business report</h2><div className="desk-actions">
      <button onClick={csv}>Download CSV</button><button onClick={pdf}>Download PDF</button>
    </div></div>
    <p>Dhaka calendar days through today. Customer and provider counts are registrations. {columns.includes("gross") && "BDT amounts use payment date, including subsequent refunds and commissions."}</p>
    {error && <p role="alert">{error}</p>}
    <div className="desk-table"><table><thead><tr>{labels.map(l=><th key={l}>{l}</th>)}</tr></thead>
      <tbody>{[totals,...values].map(row=><tr key={row[0]}>{row.map((cell,i)=><td key={i}>{cell}</td>)}</tr>)}</tbody></table></div>
  </section>;
}

export default function AdminDesk() {
  const { pathname } = useLocation();
  const { id } = useParams();
  const [params,change] = useSearchParams();
  const { user } = useAuth();
  const section = pathname.split("/")[2];
  const page = Number(params.get("page")) || 1;
  const hours = params.get("hours") || "2";
  const days = params.get("days") || "30";
  const kind = section==="unmatched" ? "unmatched" : params.get("kind");
  const q = params.get("q");
  const title = { search:"Global search",people:"User investigation",jobs:"Booking investigation",reports:"Business reports",
    attention:"Needs attention",unmatched:"Unmatched requests" }[section];
  const path = {
    search:q && "/search?q="+encodeURIComponent(q)+"&page="+page,
    people:"/users/"+id+"?page="+page, jobs:"/bookings/"+id,
    reports:"/reports?days="+encodeURIComponent(days),
    unmatched:"/attention?kind=unmatched&hours="+encodeURIComponent(hours)+"&page="+page,
    attention:kind && "/attention?kind="+encodeURIComponent(kind)+"&page="+page,
  }[section];
  function move(number) {
    const next = new URLSearchParams(params);
    next.set("page",number);
    change(next);
  }
  return <div className="market-admin">
    <div className="ma-heading"><div><Link to="/admin/dashboard">← Overview</Link><h1>{title}</h1></div>
      <span className="ma-pill">{user.adminLevel} admin</span></div>
    <SearchBox key={q}/>
    {section==="attention" && <Attention/>}
    {section==="unmatched" && <form className="desk-actions" onSubmit={e=>{
      e.preventDefault(); change({hours:e.currentTarget.elements.hours.value});
    }}><label>Waiting at least <input key={hours} name="hours" type="number" min="1" max="168" defaultValue={hours} required/> hours</label><button>Apply</button></form>}
    {section==="reports" && <label>Reporting period <select value={days} onChange={e=>change({days:e.target.value})}>
      {[7,30,90].map(n=><option key={n} value={n}>Last {n} days</option>)}</select></label>}
    {path && <Resource path={path} key={path}>{(data,reload)=><>
      {section==="search" && <Results data={data}/>}
      {section==="people" && <Profile data={data} reload={reload}/>}
      {section==="jobs" && <Investigation data={data}/>}
      {section==="reports" && <Reports rows={data.rows}/>}
      {data.rows && section!=="reports" && <AttentionList rows={data.rows} kind={kind}/>}
      {(page>1 || data.more) && <div className="desk-actions">
        <button disabled={page<=1} onClick={()=>move(page-1)}>Previous</button> Page {page}
        <button disabled={!data.more} onClick={()=>move(page+1)}>Next</button>
      </div>}
    </>}</Resource>}
  </div>;
}

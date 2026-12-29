import { money, when, readRecent } from "../utils/business";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, History, ShieldCheck, X, ChevronRight, CircleUserRound } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/useAuth";
import { useCatalogue } from "../services/catalogue";
import "./business.css";

export function Maintenance() {
  const {maintenance} = useCatalogue();
  return maintenance ? <p className="hl-panel hl-maintenance" role="status">Maintenance · New requests, quotations and booking confirmations are paused. Existing appointments, payments and support remain available.</p> : null;
}

export function Charges({job}) {
  const price = job.pricing;
  return <details className="hl-panel hl-charges">
    <summary>Price breakdown</summary>
    <div className="hl-line"><span>{price ? price.tier + " package" : "Accepted offer"}</span>
      <strong>{money(price?.packagePrice ?? job.agreedPrice)}</strong></div>
    {!!price?.discount && <>
      <div className="hl-line"><span>Coupon {price.coupon}</span><strong>−{money(price.discount)}</strong></div>
      <div className="hl-line"><strong>Agreed total</strong><strong>{money(job.agreedPrice)}</strong></div>
    </>}
    <p>Payment · {job.paymentStatus}{job.refund?.status && " · Refund " + job.refund.status}</p>
    <small>No extra customer fee is added. Materials are included only when agreed in the scope.</small>
  </details>;
}

export function Revisit({job,customer,refresh}) {
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const [start,setStart] = useState("");
  const [issue,setIssue] = useState("");
  const v = job.revisit;
  const open = new Date(job.warrantyUntil) > new Date();
  async function act(action) {
    setBusy(true);
    try {
      await api.post("/business/revisit/"+job._id,{action,start,issue,response:issue});
      setMessage("Revisit updated.");
      await refresh();
    } catch (err) { setMessage(err.response?.data?.message || "Could not update revisit."); }
    finally { setBusy(false); }
  }
  return <section className="hl-panel hl-revisit">
    <div className="hl-line"><h2><ShieldCheck/>Warranty revisit</h2><span className="hl-tag">Free · 60 min</span></div>
    {job.warrantyUntil && <small>Warranty {open?"ends":"ended"} {when(job.warrantyUntil)} (Dhaka)</small>}
    {v && <div><strong className="hl-tag">{v.status}</strong> {when(v.startTime)} Dhaka<p>{v.issue}</p>{v.response && <p>Provider response · {v.response}</p>}</div>}
    {customer && open && (!v || v.status==="declined") && <>
      <label>What needs fixing?<textarea rows={3} maxLength={500} value={issue} onChange={e=>setIssue(e.target.value)}/></label>
      <label>Preferred time in Dhaka<input type="datetime-local" value={start} onChange={e=>setStart(e.target.value)}/></label>
      <button disabled={busy || !issue.trim() || !start} onClick={()=>act("request")}>Request revisit</button>
    </>}
    {!customer && v?.status==="requested" && <>
      <label>Reason if declining<input value={issue} maxLength={300} onChange={e=>setIssue(e.target.value)}/></label>
      <div className="hl-row"><button disabled={busy} onClick={()=>act("approve")}>Accept visit</button>
        <button disabled={busy || !issue.trim()} onClick={()=>act("decline")}>Decline</button></div>
    </>}
    {customer && v?.status==="scheduled" && new Date(v.startTime)<=new Date() &&
      <button disabled={busy} onClick={()=>act("complete")}>Confirm issue resolved</button>}
    {message && <small role="status">{message}</small>}
  </section>;
}

export function WorkspaceSearch({menu,user}) {
  const dialog = useRef(null);
  const [term,setTerm] = useState("");
  const [open,setOpen] = useState(false);
  const [matches,setMatches] = useState(null);
  const navigate = useNavigate();
  const admin = user.role==="admin";
  const q = term.trim().toLowerCase();
  useEffect(()=>{
    const el = dialog.current;
    const show = () => { el.showModal(); setOpen(true); };
    function key(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==="k") {
        e.preventDefault();
        if (!el.open) show();
      }
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[]);
  useEffect(()=>{
    if (!open || admin || q.length<2) return;
    const controller = new AbortController();
    const timer=setTimeout(()=>api.get("/business/search",{params:{q},signal:controller.signal})
      .then(r=>setMatches({q,rows:r.data.rows}))
      .catch(()=>{if (!controller.signal.aborted) setMatches({q,error:true});}),220);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[open,q,admin]);
  const pages = menu.filter(item=>item.label.toLowerCase().includes(q));
  return <>
    <button className="hl-search" title="Search workspace (Ctrl + K)" aria-label="Search workspace" onClick={()=>{dialog.current.showModal();setOpen(true);}}><Search size={17}/></button>
    <dialog ref={dialog} aria-label="Workspace search" className="hl-panel hl-dialog" onClose={()=>{setOpen(false);setTerm("");setMatches(null);}}>
      <form className="hl-row" onSubmit={e=>{
        e.preventDefault();
        if(admin && q.length>=2) {
          dialog.current.close();
          navigate("/admin/search?q="+encodeURIComponent(term.trim()));
        }
      }}>
        <input type="search" aria-label="Search pages and records" placeholder="Page, booking, service or ID" value={term} onChange={e=>setTerm(e.target.value)} maxLength={90}/>
        {admin && <button type="submit" disabled={q.length<2}>Search records</button>}
        <button type="button" aria-label="Close search" onClick={()=>dialog.current.close()}><X size={17}/></button>
      </form>
      {pages.length>0 && <small>Workspace pages</small>}
      {pages.map(item=><Link key={item.path} to={item.path} onClick={()=>dialog.current.close()}>{item.label}<ChevronRight size={16}/></Link>)}
      {!admin && q.length>=2 && (matches?.q!==q ? <p>Searching…</p> : matches.error ? <p>Search unavailable.</p> :
        matches.rows?.length ? <><small>Matching records</small>{matches.rows.map(row=><Link key={row.path+row.id} to={row.path} onClick={()=>dialog.current.close()}>{row.label} · {row.status}</Link>)}</>
          : <p>No matching records.</p>)}
    </dialog>
  </>;
}

export function RecentPros() {
  const {user} = useAuth();
  const key="hl-recent-"+(user?.id || user?._id || "guest");
  const [hidden,setHidden]=useState(false);
  const profiles=readRecent(key);
  if (!profiles.length || hidden) return null;
  return <section className="hl-panel hl-recent"><div className="hl-line"><h2><History/>Recently viewed</h2>
    <button type="button" onClick={()=>{localStorage.removeItem(key);setHidden(true);}}>Clear history</button></div>
    <div className="hl-row">{profiles.map(p=><Link key={p.id} to={"/professionals/"+p.id}><CircleUserRound size={17}/>{p.name}</Link>)}</div>
  </section>;
}


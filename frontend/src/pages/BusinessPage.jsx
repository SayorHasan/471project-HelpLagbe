import { ExternalLink, ChartColumn, SlidersHorizontal, TicketPercent, Wallet, Printer, RefreshCw, BadgeCheck, History, ShieldCheck } from "lucide-react";
import UserAvatar from "../components/common/UserAvatar";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import api from "../services/api";
import { loadCatalogue } from "../services/catalogue";
import { money, when } from "../utils/business";
import { BookAgain } from "../components/customer/CustomerTools";
import { dateOf, earningsSummary } from "./provider/earningsSummary";

const localDate = value => new Date(+new Date(value) + 21600000).toISOString().slice(0,10);
const pct = (n,d) => Number.isFinite(n) && d>0 ? Math.round(n*100/d)+"%" : "—";

function Metrics({items}) {
  return <div className="hl-metrics">{items.map(([label,value])=>
    <div key={label}><small>{label}</small><strong>{value ?? "—"}</strong></div>)}</div>;
}

function Executive({data,save,busy,refresh}) {
  const {config,coupons,requests,hired,customers,repeat,received,savings} = data;
  return <>
    <section className="hl-panel">
      <div className="hl-line"><h2><ChartColumn/>Marketplace performance</h2><div className="hl-row"><span className="hl-tag">Last 30 days</span>{refresh}</div></div>
      <Metrics items={[["Requests",Number.isFinite(requests) ? requests : "—"],["Hire rate",pct(hired,requests)],["Repeat customers",pct(repeat,customers)],
        ["Payments received",money(received)],["Coupon savings",money(savings)]]}/>
      <small>Dhaka dates. Hire rate uses requests created in this period. Repeat customers had at least two completed bookings created in the period. Payments exclude full refunds.</small>
    </section>
    <section className="hl-panel"><h2><SlidersHorizontal/>Platform controls</h2>
      <small>Maintenance pauses new requests, offers and acceptance. Existing work, payments, support and admin tools stay online.</small>
      {["maintenance","instantEnabled","couponsEnabled"].map((key,i)=>{
        const enabled=i===0?!!config[key]:config[key]!==false;
        const title=["Maintenance mode","Instant booking","Coupon redemption"][i];
        return <div key={key} className="hl-line"><strong>{title}</strong>
          <button role="switch" aria-label={title} aria-checked={enabled} disabled={busy}
            onClick={()=>window.confirm((enabled?"Disable ":"Enable ")+title+"?") &&
              save("patch","controls",{key,value:!enabled,version:config.version})}>{enabled?"On":"Off"}</button>
        </div>;
      })}
    </section>
    <section className="hl-panel"><h2><TicketPercent/>Coupon management</h2>
      <small>Coupons reduce the agreed provider price on opted-in instant packages. Each confirmed booking uses one redemption, including later cancellations. No stacking.</small>
      <form className="hl-row hl-entry" onSubmit={async e=>{
        e.preventDefault();
        const form=e.currentTarget;
        const fields=Object.fromEntries(new FormData(form));
        if (await save("post","coupons",{...fields,code:fields.code.toUpperCase(),percent:+fields.percent,limit:+fields.limit})) form.reset();
      }}>
        <label>Code<input name="code" required pattern="[a-zA-Z0-9\-]{3,24}" placeholder="DHAKA10"/></label>
        <label>Percent<input type="number" name="percent" min="1" max="50" required/></label>
        <label>Total uses<input type="number" name="limit" min="1" max="100000" required/></label>
        <label>Last day in Dhaka<input type="date" name="expires" min={localDate(new Date())} required/></label>
        <button disabled={busy}>Create coupon</button>
      </form>
      {coupons.map(c=><div key={c._id} className="hl-line"><span><b>{c.code} · {c.percent}%</b>
        <br/>{c.used} of {c.limit} redeemed · Ends {when(c.expiresAt)}</span>
        <button disabled={busy || new Date(c.expiresAt)<=new Date() || c.used>=c.limit}
          onClick={()=>save("patch","coupons/"+c._id,{enabled:!c.enabled})}>
          {new Date(c.expiresAt)<=new Date()?"Expired":c.used>=c.limit?"Exhausted":c.enabled?"Pause":"Resume"}</button></div>)}
      {!coupons.length && <p className="hl-empty">No coupons created.</p>}
    </section>
  </>;
}

function Provider({data,user,save,busy,refresh}) {
  const [month,setMonth]=useState(localDate(new Date()).slice(0,7));
  const {jobs,rating,expenses}=data;
  const completed=jobs.filter(j=>j.status==="completed").length;
  const closed=completed+jobs.filter(j=>j.status==="cancelled").length;
  const score=closed && rating?.reviews ? Math.round(50*completed/closed+10*rating.average) : null;
  const monthly = month ? jobs.filter(j=>localDate(dateOf(j)).startsWith(month)) : jobs;
  const ledger=earningsSummary(monthly,new Date());
  const costs=expenses.filter(e=>e.date.startsWith(month));
  const spent=costs.reduce((sum,e)=>sum+e.amount,0);
  const income=(ledger.paid-ledger.refunded-ledger.fees)/100;
  const profile=window.location.origin+"/professionals/"+(user.id || user._id);
  return <>
    <section className="hl-panel hl-passport">
      <div className="hl-line">
        <h2><BadgeCheck/>Digital skill passport</h2>
        <div className="hl-row"><small>{new Date().toLocaleDateString("en-GB",{dateStyle:"medium",timeZone:"Asia/Dhaka"})}</small>{refresh}</div>
      </div>
      <div className="passport-identity">
        <UserAvatar user={user} className="passport-photo" aria-hidden="true"/>
        <div>
          <h3>{user.name}</h3>
          <div className="hl-row">
            {data.approved ? <span className="hl-tag"><BadgeCheck size={16}/>Approved provider</span> : <small>Verification pending or inactive</small>}
            {data.years>0 && <small>{data.years} {data.years===1?"year":"years"} of experience</small>}
          </div>
        </div>
        {data.approved && <div className="passport-actions">
          <a className="hl-profile-link" href={profile} target="_blank" rel="noopener noreferrer">View public profile <ExternalLink size={15}/></a>
          <button onClick={()=>window.print()}><Printer size={16}/>Print or save PDF</button>
        </div>}
      </div>
      <Metrics items={[["Completed jobs",completed],["Completion rate",pct(completed,closed)],
        [rating?.reviews ? "Rating · "+rating.reviews+(rating.reviews===1?" review":" reviews") : "Rating",rating?.reviews ? rating.average.toFixed(1)+" / 5":"New"],
        ["Performance score",score==null?"Unrated":score+" / 100"]]}/>
      <div className="passport-services">
        <div className="hl-line"><strong>Services</strong><Link to="/provider/profile">Edit profile</Link></div>
        <ul>{[...new Set(data.categories)].map(category=><li key={category}>{category}</li>)}</ul>
        {!!data.skills?.length && <p>Self-reported skills · {[...new Set(data.skills)].join(", ")}</p>}
      </div>
      <details className="passport-help">
        <summary>How is my performance score calculated?</summary>
        <p>Your average customer rating and completion rate each count for half. Closed jobs include cancellations by either party. Your score appears after your first review and closed job.</p>
      </details>
    </section>
    <section className="hl-panel"><div className="hl-line"><h2><Wallet/>Expenses and profit</h2>
      <label>Reporting month (Dhaka)<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>
    </div>
    <Metrics items={[["Received",money(ledger.paid/100)],["Refunds",money(ledger.refunded/100)],
      ["Commission",money(ledger.fees/100)],["Expenses",money(spent)],["Net profit",money(income-spent)]]}/>
    <small>Net profit uses payments received for completed jobs, minus refunds, commission and expenses. Clear the month to see all time.</small>
    <form className="hl-row hl-entry" onSubmit={async e=>{
      e.preventDefault();
      const form=e.currentTarget;
      const fields=Object.fromEntries(new FormData(form));
      if(await save("post","expenses",{...fields,amount:+fields.amount})){
        setMonth(fields.date.slice(0,7));
        form.reset();
      }
    }}>
      <label>Type<select name="category">{["Materials","Transport","Tools","Other"].map(t=><option key={t}>{t}</option>)}</select></label>
      <label>Date<input type="date" name="date" max={localDate(new Date())} defaultValue={localDate(new Date())} required/></label>
      <label>Cost (৳)<input type="number" name="amount" min="1" max="10000000" required/></label>
      <label>Note<input placeholder="Optional" name="note" maxLength={150}/></label>
      <button disabled={busy}>Add expense</button>
    </form>
    {costs.map(e=><div className="hl-line" key={e._id}><div><strong>{e.category}</strong><p>{e.date}{e.note && " · "+e.note}</p></div><strong className="hl-cost">{money(e.amount)}</strong>
      <button disabled={busy} onClick={()=>window.confirm("Remove this expense?") && save("delete","expenses/"+e._id)}>Remove</button></div>)}
    {!costs.length && <p className="hl-empty">No expenses for this period.</p>}
    </section>
  </>;
}

function Household({jobs,refresh}) {
  const [text,setText]=useState("");
  const [year,setYear]=useState("");
  const [covered,setCovered]=useState(false);
  const [limit,setLimit]=useState(10);
  const completed=jobs.filter(j=>j.status==="completed");
  const years=[...new Set(completed.map(j=>localDate(j.startTime).slice(0,4)))];
  const active=j=>new Date(j.warrantyUntil)>new Date();
  const visible=completed.filter(j=>localDate(j.startTime).startsWith(year) && (!covered || active(j)) &&
    [j.jobCategory,j.jobTitle,j.provider?.name,j.serviceAddress,j.serviceArea].join(" ").toLowerCase().includes(text.trim().toLowerCase()));
  const totals=earningsSummary(visible,new Date());
  return <section className="hl-panel">
    <div className="hl-line"><h2><History/>Completed services</h2>{refresh}</div>
    <div className="hl-row hl-filters">
      <label>Search records<input type="search" placeholder="Service, address or professional" value={text} onChange={e=>setText(e.target.value)}/></label>
      <label>Service year<select value={year} onChange={e=>setYear(e.target.value)}><option value="">All years</option>
        {years.map(y=><option key={y}>{y}</option>)}</select></label>
      <label className="hl-check"><input type="checkbox" checked={covered} onChange={e=>setCovered(e.target.checked)}/> Under warranty</label>
    </div>
    <Metrics items={[["Completed visits",visible.length],["Paid after refunds",money((totals.paid-totals.refunded)/100)],
      ["Awaiting payment",money(totals.due/100)],["Active warranties",visible.filter(active).length]]}/>
    {visible.slice(0,limit).map(j=><article key={j._id} className="hl-line">
      <div><b>{j.jobTitle} · {money(j.agreedPrice)}</b>
        <p>{when(j.startTime)} · {j.provider?.name} · {j.refund?.status || j.paymentStatus}</p>
        <small>{j.serviceAddress}</small>
        {j.warrantyUntil && <p className="hl-tag">Warranty {active(j)?"until":"ended"} {when(j.warrantyUntil)}</p>}
      </div><div className="hl-row"><Link to={"/customer/bookings/"+j._id}>Details & documents</Link><BookAgain booking={j}/></div>
    </article>)}
    {!visible.length && <p className="hl-empty">No completed visits match these filters.</p>}
    {visible.length>limit && <button onClick={()=>setLimit(limit+10)}>Load more</button>}
  </section>;
}

export default function BusinessPage() {
  const {user,workspaceVersion}=useAuth();
  const [data,setData]=useState(null);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [revision,reload]=useState(0);
  const admin=user.role==="admin";
  useEffect(()=>{
    const controller=new AbortController();
    const paths=admin?["executive","controls"]:["records"];
    Promise.all(paths.map(path=>api.get("/business/"+path,{signal:controller.signal})))
      .then(results=>{setData(Object.assign({},...results.map(r=>r.data)));setError("");})
      .catch(()=>{if(!controller.signal.aborted) setError("Could not refresh this workspace. Try again.");});
    return ()=>controller.abort();
  },[admin,workspaceVersion,revision]);
  async function save(method,path,body) {
    setBusy(true);
    setMessage("");
    try {
      await api.request({method,url:"/business/"+path,data:body});
      if(path==="controls") await loadCatalogue();
      setMessage("Changes saved.");
      reload(v=>v+1);
      return true;
    } catch(err){setMessage(err.response?.data?.message || "Could not save changes.");return false;}
    finally{setBusy(false);}
  }
  const visits=data?.jobs?.filter(j=>j.revisit && ["requested","scheduled"].includes(j.revisit.status)) || [];
  const refresh = <button onClick={()=>reload(v=>v+1)} aria-label="Refresh records"><RefreshCw size={15}/>Refresh</button>;
  return <div className="hl-business">
    {!data && error && refresh}
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p className="hl-empty" role="status">Loading records…</p>}
    {!!visits.length && <section className="hl-panel"><h2><ShieldCheck/>Warranty revisits</h2>
      {visits.map(j=><Link key={j._id} to={"/"+user.role+"/bookings/"+j._id}>{j.jobTitle} · {j.revisit.status} · {when(j.revisit.startTime)} →</Link>)}</section>}
    {data && (admin ? <Executive {...{data,busy,save,refresh}}/> : user.role==="provider" ?
      <Provider {...{data,user,busy,save,refresh}}/> : <Household jobs={data.jobs} refresh={refresh}/>)}
    {message && <p className="hl-feedback" role="status">{message}</p>}
  </div>;
}

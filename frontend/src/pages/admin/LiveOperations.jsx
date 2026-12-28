import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Activity, ArrowUpRight, CalendarDays, Clock3, ClipboardList, RefreshCw, Users } from "lucide-react";
import { useRealtimeSocket } from "../../context/useRealtimeSocket";
import api from "../../services/api";
import { When } from "../../components/WorkspaceTools";
import { T } from "../../Language";
import "./dashboard.css";
import "./live.css";

const queues = {
  active: ["In progress", Activity, "Work underway, including jobs awaiting completion review."],
  late: ["Past start time", Clock3, "Still confirmed after the scheduled start. Check with the parties before taking action."],
  scheduled: ["Upcoming", CalendarDays, "Confirmed jobs ordered by scheduled start."],
  requests: ["Open requests", ClipboardList, "Future requests, with urgent jobs first."],
  providers: ["Online providers", Users, "Connected, approved providers. Accepting work reflects their preference, not schedule availability."],
};

function Record({ row, kind }) {
  if (kind === "providers") return <Link to={"/admin/people/"+row._id}>
    <div><strong>{row.name}</strong><small>{row.serviceCategories?.join(", ")}</small></div>
    <span>{row.serviceAreas?.join(", ")}</span>
    <b>{row.accepting ? "Accepting work" : "Paused"}</b><ArrowUpRight size={17}/>
  </Link>;
  if (kind === "requests") return <Link to={"/admin/search?q="+row._id}>
    <div><strong>{row.title || row.category}</strong><small>{row.area} · {row.category}</small></div>
    <When value={row.preferredStart}/>
    <b>{row.urgent ? "Urgent" : "Open"}</b><ArrowUpRight size={17}/>
  </Link>;
  const stage = row.workSubmittedAt ? "Work submitted" : kind==="active" ? "In progress"
    : row.arrivedAt ? "Arrived" : row.onTheWayAt ? "On the way" : "Confirmed";
  return <Link to={"/admin/jobs/"+row._id}>
    <div><strong>{row.jobTitle || row.jobCategory}</strong><small>{row.serviceArea} · {row.provider?.name}</small></div>
    <When value={row.startTime}/><b>{stage}</b><ArrowUpRight size={17}/>
  </Link>;
}

export default function LiveOperations() {
  const socket = useRealtimeSocket();
  const [params,setParams] = useSearchParams();
  const kind = Object.hasOwn(queues,params.get("kind")) ? params.get("kind") : "active";
  const page = Math.min(10000,Math.max(1,parseInt(params.get("page"),10)||1));
  const [snapshot,setSnapshot] = useState(null);
  const [connected,setConnected] = useState(false);
  const [failed,setFailed] = useState(false);
  const [revision,refresh] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    let loading = false, queued = false;
    async function load() {
      if (document.hidden || controller.signal.aborted) return;
      if (loading) { queued = true; return; }
      loading = true;
      try {
        const {data} = await api.get("/admin/desk/live",{params:{kind,page},signal:controller.signal});
        if (controller.signal.aborted) return;
        setSnapshot({...data,kind,page});
        setFailed(false);
      } catch (error) {
        if (controller.signal.aborted) return;
        if ([401,403].includes(error.response?.status)) setSnapshot(null);
        setFailed(true);
      } finally {
        loading=false;
        if (queued) { queued=false; load(); }
      }
    }
    function reconnect() { setConnected(true); load(); }
    function disconnect() { setConnected(false); }
    socket?.on("connect",reconnect);
    socket?.on("disconnect",disconnect);
    socket?.on("operations:changed",load);
    document.addEventListener("visibilitychange",load);
    const timer=setInterval(load,30000);
    // Defer the first request to avoid duplicate loads during StrictMode setup.
    const initial=setTimeout(()=>{setConnected(Boolean(socket?.connected)); load();},0);
    return ()=>{
      clearTimeout(initial);
      clearInterval(timer);
      controller.abort();
      document.removeEventListener("visibilitychange",load);
      socket?.off("connect",reconnect);
      socket?.off("disconnect",disconnect);
      socket?.off("operations:changed",load);
    };
  },[socket,kind,page,revision]);

  const current = snapshot?.kind===kind && snapshot.page===page ? snapshot : null;
  const unavailable = kind==="providers" && current?.counts.providers===null;
  return <div className="market-admin live-admin">
    <header className="ma-heading">
      <div><Link to="/admin/dashboard">← Overview</Link><h1><T>Live Operations</T></h1></div>
      <div className="live-controls">
        <span data-live={connected && !failed}>{failed ? "Update failed" : connected ? "Live" : "30s refresh"}</span>
        {snapshot && <small>Updated {new Date(snapshot.asOf).toLocaleTimeString("en-GB",{timeZone:"Asia/Dhaka"})} Dhaka</small>}
        <button onClick={()=>refresh(n=>n+1)}><RefreshCw size={15}/>Refresh</button>
      </div>
    </header>
    {failed && <p role="alert">Could not refresh operations. {snapshot && "Showing the last successful update."} Try Refresh.</p>}
    <div className="live-metrics">
      {Object.entries(queues).map(([key,[label,Icon]])=>
        <button key={key} aria-pressed={kind===key} onClick={()=>setParams({kind:key})}>
          <Icon size={19}/><strong>{snapshot?.counts[key] ?? "—"}</strong>{label}
        </button>)}
    </div>
    <div className="live-body">
      <section className="ma-card">
        <h2>{queues[kind][0]}</h2><p>{queues[kind][2]}</p>
        {!current && !failed && <div className="workspace-skeleton" role="status">Loading…</div>}
        {current && <div className="live-list">
          {current.rows.map(row=><Record key={row._id} kind={kind} row={row}/>)}
          {!current.rows.length && <p>{unavailable ? "Provider presence is unavailable." : "No records in this view."}</p>}
        </div>}
        {(page>1 || current?.more) && <div className="ma-title">
          <button disabled={page===1} onClick={()=>setParams({kind,page:page-1})}>Previous</button>
          Page {page}
          <button disabled={!current?.more} onClick={()=>setParams({kind,page:page+1})}>Next</button>
        </div>}
      </section>
      <aside className="ma-card">
        <h2>Demand by area</h2><p>Top areas by open requests</p>
        {snapshot?.byArea.map(area=><div className="live-area" key={area._id}>
          <span>{area._id || "Unspecified"}</span><strong>{area.count}</strong>
          <progress aria-label={area._id || "Unspecified"} max={snapshot.byArea[0].count} value={area.count}/>
        </div>)}
        {snapshot && !snapshot.byArea.length && <p>No open requests.</p>}
        <Link to="/admin/unmatched">Requests without quotes →</Link>
        <Link to="/admin/attention">Needs attention →</Link>
      </aside>
    </div>
  </div>;
}

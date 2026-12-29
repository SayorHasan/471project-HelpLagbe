import { Link } from "react-router-dom";
import "./dashboard.css";
import { taka } from "../../components/workspaceFormat";
import { useState, useEffect, useCallback, useRef } from "react";
import api from "../../services/api";
import { T } from "../../Language";
import FinanceActions from "../booking/FinanceActions";

export default function Finance() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const request = useRef(null);
  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/finance", { params: { page }, signal: controller.signal });
      if (!controller.signal.aborted) setData(response.data);
    } catch {
      if (!controller.signal.aborted) {
        setData(null);
        setError("Unable to retrieve finance requests.");
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [page]);
  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => {
      clearTimeout(timer);
      request.current?.abort();
    };
  }, [load]);
  function move(next) {
    setLoading(true);
    setData(null);
    setPage(next);
  }
  return <section className="market-admin finance-queue">
    <header className="ma-heading">
      <div>
        <Link to="/admin/dashboard">← <T>Overview</T></Link>
        <h1><T>Refunds & payouts</T></h1>
      </div>
      <button disabled={loading} onClick={load}><T>{loading ? "Refreshing…" : "Refresh"}</T></button>
    </header>
    {error && <p role="alert"><T>{error}</T></p>}
    {loading && !data && <div className="workspace-skeleton" role="status"><T>Loading records…</T></div>}
    {data?.entries?.length === 0 && <p className="ma-card"><T>No requests yet</T></p>}
    {data?.entries?.map(job => <article className="ma-card" key={job._id}>
      <div className="ma-title">
        <h2>{job.jobTitle || "Booking"}</h2>
        <strong>{taka(job.paymentAmount ?? job.agreedPrice)}</strong>
      </div>
      <p>{job.customer?.name} → {job.provider?.name} · {job.paymentMethod}</p>
      <Link to={"/admin/jobs/" + job._id}><T>Booking investigation</T> · {job._id} →</Link>
      <FinanceActions role="admin" job={job} refresh={load} />
    </article>)}
    <nav className="ma-actions" aria-label="Finance pages">
      <button disabled={loading || page === 1} onClick={() => move(page - 1)}><T>Previous</T></button>
      <span aria-current="page">{page}</span>
      <button disabled={loading || !data?.more} onClick={() => move(page + 1)}><T>Next</T></button>
    </nav>
  </section>;
}

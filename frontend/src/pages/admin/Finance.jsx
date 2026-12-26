import { useState, useEffect, useCallback } from "react";
import api from "../../services/api";
import { T } from "../../Language";
import FinanceActions from "../booking/FinanceActions";

export default function Finance() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await api.get("/finance", { params: { page } });
      setData(response.data);
      setError("");
    } catch { setError("Unable to retrieve finance requests."); }
  }, [page]);
  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);
  return <section className="job-tools">
    <div>
      <h1><T>Refunds & payouts</T></h1>
      <button onClick={load}><T>Refresh</T></button>
    </div>
    {error && <p role="alert">{error}</p>}
    {data?.entries?.length === 0 && <p><T>No requests yet</T></p>}
    {data?.entries?.map(job => <article key={job._id}>
      <h2>{job.jobTitle || "Booking"} · ৳{job.paymentAmount ?? job.agreedPrice}</h2>
      <p>{job.customer?.name} → {job.provider?.name} · {job.paymentMethod} · {job._id}</p>
      <FinanceActions role="admin" job={job} refresh={load} />
    </article>)}
    <div>
      <button disabled={page === 1} onClick={() => setPage(page - 1)}><T>Previous</T></button>
      <span>{page}</span>
      <button disabled={!data?.more} onClick={() => setPage(page + 1)}><T>Next</T></button>
    </div>
  </section>;
}

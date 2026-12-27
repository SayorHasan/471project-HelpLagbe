import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { T } from "../Language";
import api from "../services/api";
import "../components/customer/CustomerTools.css";

export function Matches({ id }) {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    api.get("/customer-tools/matches/" + id, { signal: controller.signal })
      .then(r => setRows(r.data.providers)).catch(() => {});
    return () => controller.abort();
  }, [id]);
  if (!rows.length) return null;
  return <section className="visit-panel customer-kit customer-matches">
    <strong className="customer-kit-heading"><T>Available professionals for this request</T></strong>
    <small><T>Based on skills, distance, ratings, completion, response time and budget. Includes new professionals.</T></small>
    <div className="visit-actions">{rows.map(p =>
      <Link key={p._id} to={"/professionals/" + p._id}><strong>{p.name}</strong><span>{p.rating ? "★ " + p.rating.toFixed(1) : <T>New</T>} · {p.completed} <T>completed</T></span></Link>)}</div>
  </section>;
}

export function Outcomes() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    api.get("/customer-tools/outcomes").then(r => setRows(r.data.rows)).catch(() => setRows(null));
  }, []);
  return <details className="visit-panel">
    <summary><T>Provider matching outcomes</T></summary>
    <p>First recommendations per public request. New providers had fewer than three closed jobs when ranked.</p>
    {!rows ? "Could not load outcomes." : !rows.length ? "No recommendations yet." :
      <div style={{ overflowX:"auto" }}><table style={{ width:"100%", textAlign:"left" }}>
        <thead><tr><th>Rank</th><th>Group</th><th>Shown</th><th>Booked</th><th>Completed</th><th>Booking rate</th></tr></thead>
        <tbody>{rows.map(({ _id, shown, booked, completed }) =>
          <tr key={_id.position + String(_id.newcomer)}><td>{_id.position}</td><td>{_id.newcomer ? "New" : "Established"}</td>
            <td>{shown}</td><td>{booked}</td><td>{completed}</td><td>{(100 * booked / shown).toFixed(1)}%</td></tr>)}</tbody>
      </table></div>}
  </details>;
}

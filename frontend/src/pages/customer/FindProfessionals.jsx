// frontend/src/pages/customer/FindProfessionals.jsx
// MODULE 1: search page
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { searchProfessionals } from "../../services/professionalService";

export default function FindProfessionals() {
  const [filters, setFilters] = useState({ keyword: "", category: "", area: "", minExperience: "" });
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const runSearch = async (event) => {
    if (event) event.preventDefault();
    setLoading(true);
    setError("");
    try {
      // only send filters the user actually filled in
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ""));
      const data = await searchProfessionals(params);
      setResults(data.professionals);
    } catch (err) {
      setError(err.response?.data?.message || "Search failed.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { runSearch(); }, []);

  const update = (name) => (e) => setFilters({ ...filters, [name]: e.target.value });

  return (
    <div className="container py-4">
      <h2 className="mb-3">Find a Professional</h2>

      <form className="row g-2 mb-4" onSubmit={runSearch}>
        <div className="col-md-3">
          <input className="form-control" placeholder="Name or skill" value={filters.keyword} onChange={update("keyword")} />
        </div>
        <div className="col-md-3">
          <input className="form-control" placeholder="Category (e.g. Plumbing)" value={filters.category} onChange={update("category")} />
        </div>
        <div className="col-md-2">
          <input className="form-control" placeholder="Area" value={filters.area} onChange={update("area")} />
        </div>
        <div className="col-md-2">
          <input className="form-control" type="number" min="0" placeholder="Min years" value={filters.minExperience} onChange={update("minExperience")} />
        </div>
        <div className="col-md-2">
          <button className="btn btn-primary w-100" type="submit">Search</button>
        </div>
      </form>

      {loading && <p>Searching...</p>}
      {error && <div className="alert alert-danger">{error}</div>}
      {!loading && !error && results.length === 0 && <p>No professionals match these filters.</p>}

      <div className="row g-3">
        {results.map((p) => (
          <div className="col-md-4" key={p._id}>
            <div className="card h-100">
              <div className="card-body">
                <h5 className="card-title">{p.name}</h5>
                <p className="mb-1"><strong>Experience:</strong> {p.experienceYears} years</p>
                <p className="mb-1"><strong>Services:</strong> {p.serviceCategories.join(", ") || "-"}</p>
                <p className="mb-2"><strong>Areas:</strong> {p.serviceAreas.join(", ") || "-"}</p>
                <Link className="btn btn-outline-primary btn-sm" to={`/professionals/${p._id}`}>View profile</Link>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// frontend/src/pages/customer/FindProfessionals.jsx
// MODULE 1: Professional Search & Discovery
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { searchProfessionals } from "../../services/professionalService";
import { SERVICE_AREAS } from "../../constants/serviceOptions";
import ServiceAreaMap from "../../components/common/ServiceAreaMap";
import "../omor-modules.css";

const SERVER = "http://localhost:3000";
const QUICK_CATEGORIES = ["Plumbing", "Electrical", "Cleaning", "AC Repair", "Painting", "Carpentry"];

// First letter of the name, shown when there is no profile photo
const initials = (name = "") => name.trim().charAt(0).toUpperCase() || "?";

// Lowest listed charge, e.g. "From 500 Tk / per hour"
const startingPrice = (charges = []) => {
  if (!charges.length) return null;
  const cheapest = charges.reduce((a, b) => (b.amount < a.amount ? b : a));
  return `From ${cheapest.amount} Tk / ${cheapest.unit}`;
};

export default function FindProfessionals() {
  const [filters, setFilters] = useState({ keyword: "", category: "", area: "", minExperience: "" });
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const searchRequestId = useRef(0);

  const runSearch = async (activeFilters = filters) => {
    const requestId = searchRequestId.current + 1;
    searchRequestId.current = requestId;
    setLoading(true);
    setError("");
    try {
      // only send the filters the user actually filled in
      const params = Object.fromEntries(Object.entries(activeFilters).filter(([, v]) => v !== ""));
      const data = await searchProfessionals(params);
      if (searchRequestId.current === requestId) {
        setResults(data.professionals);
      }
    } catch (err) {
      if (searchRequestId.current === requestId) {
        setError(err.response?.data?.message || "Search failed. Is the backend running?");
      }
    } finally {
      if (searchRequestId.current === requestId) setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const requestId = searchRequestId.current + 1;
    searchRequestId.current = requestId;
    searchProfessionals({})
      .then((data) => {
        if (active && searchRequestId.current === requestId) {
          setResults(data.professionals);
        }
      })
      .catch((err) => {
        if (active && searchRequestId.current === requestId) {
          setError(
            err.response?.data?.message || "Search failed. Is the backend running?"
          );
        }
      })
      .finally(() => {
        if (active && searchRequestId.current === requestId) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const update = (name) => (e) => setFilters({ ...filters, [name]: e.target.value });

  const pickCategory = (category) => {
    const next = { ...filters, category: filters.category === category ? "" : category };
    setFilters(next);
    runSearch(next);
  };

  const onSubmit = (e) => { e.preventDefault(); runSearch(); };

  return (
    <div className="om-page">
      <section className="om-hero">
        <h1>Find trusted professionals near you</h1>
        <p>Verified experts for every home service. Compare skills, experience and prices.</p>
        <form className="om-searchbar" onSubmit={onSubmit}>
          <input placeholder="What do you need? (name or skill)" value={filters.keyword} onChange={update("keyword")} />
          <input placeholder="Category" value={filters.category} onChange={update("category")} />
          <select value={filters.area} onChange={update("area")} aria-label="Service area">
            <option value="">All service areas</option>
            {SERVICE_AREAS.map((area) => (
              <option value={area} key={area}>{area}</option>
            ))}
          </select>
          <input type="number" min="0" placeholder="Min. years" value={filters.minExperience} onChange={update("minExperience")} />
          <button className="om-btn" type="submit">Search</button>
        </form>
      </section>

      <div className="om-chips">
        {QUICK_CATEGORIES.map((c) => (
          <button key={c} type="button" className={`om-chip ${filters.category === c ? "active" : ""}`} onClick={() => pickCategory(c)}>
            {c}
          </button>
        ))}
      </div>

      {loading && <div className="om-loading">Searching professionals...</div>}
      {error && <div className="om-error">{error}</div>}
      {!loading && !error && results.length === 0 && (
        <div className="om-empty">No professionals match your filters. Try removing a filter.</div>
      )}

      {!loading && !error && results.length > 0 && (
        <>
          <p className="om-count">{results.length} professional{results.length > 1 ? "s" : ""} found</p>
          {filters.area && (
            <ServiceAreaMap area={filters.area} professionals={results} />
          )}
          <div className="om-grid">
            {results.map((p) => (
              <div className="om-card" key={p._id}>
                <div className="om-card-head">
                  {p.profileImage
                    ? <img className="om-avatar" src={SERVER + p.profileImage} alt={p.name} />
                    : <div className="om-avatar">{initials(p.name)}</div>}
                  <div>
                    <p className="om-name">{p.name}<span className="om-verified">Verified</span></p>
                    <p className="om-sub">{p.experienceYears} years experience</p>
                  </div>
                </div>

                {p.serviceCategories.length > 0 && (
                  <div className="om-tags">
                    {p.serviceCategories.map((c) => <span className="om-tag" key={c}>{c}</span>)}
                  </div>
                )}
                {p.serviceAreas.length > 0 && (
                  <div className="om-tags">
                    {p.serviceAreas.map((a) => <span className="om-tag om-tag-gray" key={a}>{a}</span>)}
                  </div>
                )}

                <div className="om-card-foot">
                  <span className="om-price">{startingPrice(p.serviceCharges) || "Price on request"}</span>
                  <Link className="om-link-btn" to={`/professionals/${p._id}`}>
                    <button className="om-btn om-btn-outline" type="button">View profile</button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

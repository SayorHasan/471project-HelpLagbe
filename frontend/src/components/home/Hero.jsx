import { useState } from "react";
import { MapPin, Search } from "lucide-react";
import { SERVICE_AREAS } from "../../constants/serviceOptions";
import ProfessionalKeywordInput from "../common/ProfessionalKeywordInput";
import photo from "../../assets/home-service.jpg";

export default function Hero({ area, onAreaChange, onSearch }) {
  const [query, setQuery] = useState("");
  return (
    <section className="home-hero" id="home">
      <div className="container hero-grid">
        <div className="hero-copy">
          <h1>Trusted home services in <span>Dhaka.</span></h1>
          <p>Find a local professional, compare quotes and book a time that works for you.</p>
          <form className="hero-search-dock" role="search" onSubmit={(event) => {
            event.preventDefault();
            onSearch(query.trim());
          }}>
            <div className="hero-query">
              <label htmlFor="hero-service-query">What do you need?</label>
              <ProfessionalKeywordInput
                id="hero-service-query"
                value={query}
                placeholder="Try AC repair or plumbing"
                onChange={setQuery}
                onSelect={onSearch}
              />
            </div>
            <label className="hero-area">
              <span><MapPin size={14} aria-hidden="true" />Your area</span>
              <select value={area} onChange={(event) => onAreaChange(event.target.value)}>
                {SERVICE_AREAS.map((name) => <option key={name}>{name}</option>)}
              </select>
            </label>
            <button type="submit" className="btn btn-primary" aria-label="Search professionals">
              <Search size={18} /> Find a pro
            </button>
          </form>
          <div className="hero-chips">
            <span>Popular</span>
            {["Plumbing", "AC Repair", "Cleaning"].map((name) => (
              <button key={name} type="button" aria-pressed={query === name}
                onClick={() => setQuery(name)}>{name}</button>
            ))}
          </div>
        </div>
        <img className="hero-photo" src={photo} width="1200" height="801" fetchPriority="high"
          alt="Electrician in protective gloves working on a wall panel" />
      </div>
    </section>
  );
}

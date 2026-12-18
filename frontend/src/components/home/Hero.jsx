
import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  MapPin,
  Search,
  Sparkles,
  Zap,
} from "lucide-react";
import { SERVICE_AREAS } from "../../constants/serviceOptions";
import ProfessionalKeywordInput from "../common/ProfessionalKeywordInput";

function Hero({
  area,
  onAreaChange,
  professionals,
  providersLoading,
  providerProfilesAvailable,
  onSearch,
}) {
  const [serviceQuery, setServiceQuery] = useState("");
  const localProfessionals = professionals.filter((professional) =>
    professional.serviceAreas?.includes(area)
  ).length;

  const chooseService = (serviceName) => {
    setServiceQuery(serviceName);
  };

  return (
    <section className="hero" id="home">
      <div className="container hero-grid">
        <div className="hero-content">
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            <span>LOCAL HELP, WITH MORE CLARITY</span>
          </div>

          <h1>
            Find your <span>kind</span>
            <br />
            of local help.
          </h1>

          <p className="hero-description">
            Tell us what needs doing. Compare verified Dhaka professionals,
            their experience, and the prices they share.
          </p>

          <div
            className="hero-availability-pill"
            role="status"
            title="Counts are approved provider profiles serving this area, not online presence."
          >
            <span className="hero-availability-spark"><Zap size={14} fill="currentColor" /></span>
            <span>
              {providersLoading
                ? "Checking verified local profiles..."
                : providerProfilesAvailable && localProfessionals > 0
                  ? `${localProfessionals} verified pro${localProfessionals === 1 ? "" : "s"} listed in ${area}`
                  : `Explore verified professionals in ${area}`}
            </span>
          </div>

          <form
            className="hero-search-dock"
            onSubmit={(event) => {
              event.preventDefault();
              onSearch(serviceQuery.trim(), area);
            }}
          >
            <div className="hero-search-service">
              <label className="hero-search-label" htmlFor="hero-service-query">
                <Search size={15} />
                WHAT DO YOU NEED?
              </label>
              <ProfessionalKeywordInput
                id="hero-service-query"
                value={serviceQuery}
                placeholder="Try “AC repair”"
                onChange={setServiceQuery}
                onSelect={(keyword) => onSearch(keyword, area)}
              />
            </div>

            <span className="search-divider" />

            <label className="hero-search-area">
              <span className="hero-search-label">
                <MapPin size={15} />
                YOUR AREA
              </span>
              <select value={area} onChange={(event) => onAreaChange(event.target.value)}>
                {SERVICE_AREAS.map((serviceArea) => (
                  <option value={serviceArea} key={serviceArea}>
                    {serviceArea}, Dhaka
                  </option>
                ))}
              </select>
            </label>

            <button type="submit" className="hero-search-submit" aria-label="Search professionals">
              <span>Find a pro</span>
              <ArrowUpRight size={18} />
            </button>
          </form>

          <div className="hero-trending">
            <span>Trending</span>
            {["Plumbing", "AC Repair", "Cleaning"].map((service) => (
              <button
                type="button"
                key={service}
                onClick={() => chooseService(service)}
              >
                {service}
              </button>
            ))}
          </div>

          <div className="hero-trust">
            <div className="trust-item"><Check size={15} /> Provider profiles reviewed</div>
            <div className="trust-item"><Check size={15} /> Compare before you hire</div>
          </div>
        </div>

        <div className="hero-visual">
          <div className="hero-image">
            <div className="hero-image-grain" />
            <div className="hero-photo-caption">
              <span className="hero-photo-mark"><Sparkles size={16} /></span>
              <span>HOME, TAKEN CARE OF</span>
            </div>
            <div className="floating-card professional-card">
              <div className="professional-avatar">H</div>
              <div className="floating-card-copy">
                <strong>One good choice changes everything.</strong>
                <span>Find a professional who fits your job.</span>
              </div>
            </div>
          </div>

          <div className="hero-live-card">
            <span className="live-card-pin"><MapPin size={15} /></span>
            <span className="live-card-copy">
              <strong>{area}, Dhaka</strong>
              <small>
                {providersLoading
                  ? <span className="home-skeleton home-skeleton-line" aria-label="Finding local professionals" />
                  : localProfessionals > 0
                    ? `${localProfessionals} verified pro${localProfessionals === 1 ? "" : "s"} serve this area`
                    : "Explore professionals serving this area"}
              </small>
            </span>
            <span className="live-card-status" aria-label="Area selected"><Check size={13} /></span>
          </div>

          <span className="hero-orbit hero-orbit-one" />
          <span className="hero-orbit hero-orbit-two" />
        </div>
      </div>
    </section>
  );
}

export default Hero;

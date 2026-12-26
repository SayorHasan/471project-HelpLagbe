import { T } from "../../Language";
import { ArrowRight, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { customerServices } from "../../services/serviceCatalog";
import { formatRate, lowestCharge } from "./rates";

export default function Services({ area, directory, onSelect }) {
  return (
    <section className="container home-section" id="services">
      <div className="home-heading">
        <h2><T>Services in</T> {area}</h2>
        <Link to={`/professionals?area=${encodeURIComponent(area)}`}>
          {directory?.pros?.length > 1 ? `Browse all ${directory.pros.length} pros` : "Browse all pros"}
          <ArrowRight size={16} />
        </Link>
      </div>
      <div className="services-grid" aria-busy={!directory}>
        {customerServices.map((service) => {
          const Icon = service.icon;
          const providers = directory?.pros?.filter((pro) => pro.serviceCategories?.includes(service.category));
          const charge = lowestCharge(providers?.flatMap((pro) => pro.serviceCharges || []), service.category);
          return (
            <button type="button" className="home-service" key={service.id} onClick={() => onSelect(service)}>
              <span className="service-icon"><Icon size={24} strokeWidth={1.8} /></span>
              <span className="service-info">
                <strong><T>{service.name}</T></strong>
                {providers ? (
                  <>
                    <span>{formatRate(charge)}</span>
                    <small>{providers.length} verified {providers.length === 1 ? "pro" : "pros"}</small>
                  </>
                ) : <small>{directory?.error ? "Check availability" : "Checking local rates…"}</small>}
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
}

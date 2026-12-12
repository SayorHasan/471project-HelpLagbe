
import { ArrowUpRight, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

function Services({
  services,
  selectedService,
  selectCategory,
  professionals,
  providersLoading,
  providerProfilesAvailable,
  area,
}) {
  return (
    <section className="section services-section" id="services">
      <div className="container">
        <div className="section-heading">
          <div>
            <span className="section-kicker">A LITTLE HELP GOES A LONG WAY</span>
            <h2>Good people for the jobs that matter.</h2>
            <p>
              Explore everyday help from people who know their craft.
            </p>
          </div>

          <Link to="/professionals" className="text-link">
            Browse all professionals <ArrowRight size={15} />
          </Link>
        </div>

        <div className="services-grid">
          {services.map((service, index) => {
            const ServiceIcon = service.icon;
            const providerCount = professionals.filter(
              (professional) =>
                professional.serviceAreas?.includes(area) &&
                professional.serviceCategories?.includes(service.category)
            ).length;
            const displayName = service.name === "Cleaning"
              ? "Home Cleaning"
              : service.name;

            return (
              <button
                className={`service-card bento-card bento-card-${index + 1} ${
                  selectedService === service.name ? "service-selected" : ""
                }`}
                key={service.name}
                type="button"
                aria-pressed={selectedService === service.name}
                onClick={() => selectCategory(service.name)}
              >
                <span className="bento-card-top">
                  <span className="bento-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <ArrowUpRight size={18} />
                </span>
                <span className="bento-art" aria-hidden="true">
                  <span className="bento-art-orbit" />
                  <span className="bento-icon">
                    <ServiceIcon size={42} strokeWidth={1.7} />
                  </span>
                </span>
                <span className="service-name">{displayName}</span>
                <span className="service-description">{service.description}</span>
                <span className="service-provider-count">
                  {providersLoading
                    ? "Checking local profiles..."
                    : providerProfilesAvailable
                      ? `${providerCount} approved pro${providerCount === 1 ? "" : "s"} in ${area}`
                      : "Browse local professionals"}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default Services;

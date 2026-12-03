
function Services({ services, selectedService, selectCategory }) {
  return (
    <section className="section services-section" id="services">
      <div className="container">
        <div className="section-heading">
          <div>
            <span className="section-kicker">WHAT CAN WE HELP WITH?</span>
            <h2>Services for everyday life.</h2>
            <p>
              Whatever the task, find someone who knows how to get it done.
            </p>
          </div>

          <a href="#services" className="text-link">
            Explore services <span>→</span>
          </a>
        </div>

        <div className="services-grid">
          {services.map((service) => (
            <button
              className={`service-card ${
                selectedService === service.name ? "service-selected" : ""
              }`}
              key={service.name}
              onClick={() => selectCategory(service.name)}
            >
              <span className="service-icon">{service.icon}</span>
              <span className="service-name">{service.name}</span>
              <span className="service-description">
                {service.description}
              </span>
              <span className="service-arrow">↗</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export default Services;


function Hero({
  services,
  selectedService,
  setSelectedService,
  location,
  setLocation,
  handleSearch,
}) {
  return (
    <section className="hero" id="home">
      <div className="container hero-grid">
        <div className="hero-content">
          <div className="eyebrow">
            <span className="eyebrow-dot"></span>
            YOUR LOCAL SERVICE MARKETPLACE
          </div>

          <h1>
            Good help is
            <br />
            <span>closer than</span> you think.
          </h1>

          <p className="hero-description">
            From everyday repairs to special services, find trusted local
            professionals who get the job done right.
          </p>

          <form className="search-panel" onSubmit={handleSearch}>
            <div className="search-field">
              <label htmlFor="service-search">WHAT DO YOU NEED?</label>
              <select
                id="service-search"
                value={selectedService}
                onChange={(event) => setSelectedService(event.target.value)}
              >
                <option value="">Choose a service</option>
                {services.map((service) => (
                  <option key={service.name} value={service.name}>
                    {service.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="search-divider"></div>

            <div className="search-field location-field">
              <label htmlFor="location-search">YOUR LOCATION</label>
              <input
                id="location-search"
                type="text"
                placeholder="Enter your area"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary search-button">
              Find professionals <span>→</span>
            </button>
          </form>

          <div className="hero-trust">
            <div className="trust-item">
              <span className="trust-check">✓</span>
              Verified professionals
            </div>
            <div className="trust-item">
              <span className="trust-check">✓</span>
              Compare quotations
            </div>
            <div className="trust-item">
              <span className="trust-check">✓</span>
              Easy booking
            </div>
          </div>
        </div>

        <div className="hero-visual">
          <div className="hero-image">
            <div className="image-overlay"></div>

            <div className="floating-card professional-card">
              <div className="professional-avatar">✓</div>
              <div>
                <strong>Trusted professionals</strong>
                <span>Find the right person for the job</span>
              </div>
            </div>

            <div className="floating-card booking-card">
              <div className="booking-icon">✦</div>
              <div>
                <strong>Simple & convenient</strong>
                <span>From request to booking</span>
              </div>
            </div>
          </div>

          <div className="hero-image-caption">
            <span className="caption-line"></span>
            <span>LOCAL EXPERTISE. BETTER EVERYDAY LIVING.</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export default Hero;

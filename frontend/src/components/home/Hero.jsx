
function Hero() {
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

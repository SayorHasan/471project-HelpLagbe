
import { Link } from "react-router-dom";

function ProviderCTA() {
  return (
    <section className="provider-section" id="become-provider">
      <div className="container">
        <div className="provider-banner">
          <div>
            <span className="section-kicker">FOR SERVICE PROFESSIONALS</span>
            <h2>Good at what you do?</h2>
            <p>
              Connect with customers, receive service requests, and grow
              your professional presence with HelpLagbe.
            </p>
          </div>

          <Link to="/register?role=provider" className="btn btn-light">
            Join as a provider <span>↗</span>
          </Link>

          <div className="provider-decoration">H</div>
        </div>
      </div>
    </section>
  );
}

export default ProviderCTA;

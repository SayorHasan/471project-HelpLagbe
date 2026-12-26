import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

export default function ProviderCTA() {
  return (
    <section className="container provider-banner" id="become-provider">
      <div>
        <h2>Find more customers in your area</h2>
        <p>Offer your skills on HelpLagbe. Set your hours and quote on jobs near you.</p>
      </div>
      <Link to="/register?role=provider" className="btn btn-primary">
        Join as a provider <ArrowRight size={18} />
      </Link>
    </section>
  );
}

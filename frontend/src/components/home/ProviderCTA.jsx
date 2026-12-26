import { T } from "../../Language";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

export default function ProviderCTA() {
  return (
    <section className="container provider-banner" id="become-provider">
      <div>
        <h2><T>Find more customers in your area</T></h2>
        <p><T>Offer your skills on HelpLagbe. Set your hours and quote on jobs near you.</T></p>
      </div>
      <Link to="/register?role=provider" className="btn btn-primary">
        <T>Join as a provider</T> <ArrowRight size={18} />
      </Link>
    </section>
  );
}


import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "../App.css";
import Navbar from "../components/common/Navbar";
import Footer from "../components/common/Footer";
import Hero from "../components/home/Hero";
import HowItWorks from "../components/home/HowItWorks";
import WhyHelpLagbe from "../components/home/WhyHelpLagbe";
import ProviderCTA from "../components/home/ProviderCTA";
import Services from "../components/home/Services";
import { customerServices } from "../services/serviceCatalog";
import { useAuth } from "../context/AuthContext";

function Home() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const [selectedService, setSelectedService] = useState("");

  const selectCategory = (serviceName) => {
    const service = customerServices.find(
      (availableService) => availableService.name === serviceName
    );

    if (isAuthenticated && user?.role === "customer" && service) {
      navigate(`/customer/requests/new?service=${service.id}`);
      return;
    }

    setSelectedService(serviceName);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="app">
      <Navbar />
      <main>
        {/* Hero */}
        <Hero />

        {/* Services */}
       <Services
          services={customerServices}
          selectedService={selectedService}
          selectCategory={selectCategory}
        />

        {/* How it works */}
        <HowItWorks />

        {/* Why HelpLagbe */}
        <WhyHelpLagbe />

        {/* Provider CTA */}
          <ProviderCTA />
      </main>

      {/* Footer */}
      <Footer />
      
    </div>
  );
}

export default Home;

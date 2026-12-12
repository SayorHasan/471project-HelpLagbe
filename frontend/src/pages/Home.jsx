
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../home.css";
import "../home-loading.css";
import Navbar from "../components/common/Navbar";
import Footer from "../components/common/Footer";
import Hero from "../components/home/Hero";
import HowItWorks from "../components/home/HowItWorks";
import WhyHelpLagbe from "../components/home/WhyHelpLagbe";
import ProviderCTA from "../components/home/ProviderCTA";
import Services from "../components/home/Services";
import ServiceCarousel from "../components/home/ServiceCarousel";
import TrustMarquee from "../components/home/TrustMarquee";
import Reveal from "../components/home/Reveal";
import { customerServices, serviceRequestCategories } from "../services/serviceCatalog";
import { searchProfessionals } from "../services/professionalService";
import { useAuth } from "../context/AuthContext";

function Home() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const [selectedService, setSelectedService] = useState("");
  const [area, setArea] = useState("Gulshan");
  const [professionals, setProfessionals] = useState([]);
  const [providersLoading, setProvidersLoading] = useState(true);
  const [providerProfilesAvailable, setProviderProfilesAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    searchProfessionals({})
      .then((data) => {
        if (active) {
          setProfessionals(data.professionals || []);
          setProviderProfilesAvailable(true);
        }
      })
      .catch(() => {
        if (active) {
          setProfessionals([]);
          setProviderProfilesAvailable(false);
        }
      })
      .finally(() => {
        if (active) setProvidersLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const selectCategory = (serviceName) => {
    const service = customerServices.find(
      (availableService) => availableService.name === serviceName
    );

    if (isAuthenticated && user?.role === "customer" && service) {
      navigate(`/customer/requests/new?service=${service.id}`);
      return;
    }

    setSelectedService(serviceName);
    const params = new URLSearchParams({
      category: service?.category || serviceName,
      area,
    });
    navigate(`/professionals?${params.toString()}`);
  };

  const browseService = (serviceName) => {
    const service = customerServices.find(
      (availableService) => availableService.name === serviceName
    );
    const params = new URLSearchParams({
      category: service?.category || serviceName,
      area,
    });
    navigate(`/professionals?${params.toString()}`);
  };

  const searchForProfessionals = (query, selectedArea) => {
    const category = serviceRequestCategories.find(
      (serviceCategory) =>
        serviceCategory.toLowerCase() === query.toLowerCase()
    );
    const params = new URLSearchParams({ area: selectedArea });
    if (category) params.set("category", category);
    else if (query) params.set("keyword", query);
    navigate(`/professionals?${params.toString()}`);
  };

  return (
    <div className="app home-page">
      <Navbar area={area} onAreaChange={setArea} />
      <main>
        <Hero
          area={area}
          onAreaChange={setArea}
          professionals={professionals}
          providersLoading={providersLoading}
          providerProfilesAvailable={providerProfilesAvailable}
          onSearch={searchForProfessionals}
        />
        <TrustMarquee professionals={professionals} area={area} />
        <Reveal>
          <Services
            services={customerServices}
            selectedService={selectedService}
            selectCategory={selectCategory}
            professionals={professionals}
            providersLoading={providersLoading}
            providerProfilesAvailable={providerProfilesAvailable}
            area={area}
          />
        </Reveal>
        <Reveal>
          <ServiceCarousel
            services={customerServices}
            professionals={professionals}
            providersLoading={providersLoading}
            onSelectService={browseService}
          />
        </Reveal>
        <Reveal>
          <HowItWorks />
        </Reveal>
        <Reveal>
          <WhyHelpLagbe />
        </Reveal>
        <Reveal>
          <ProviderCTA />
        </Reveal>
      </main>
      <Footer />
    </div>
  );
}

export default Home;

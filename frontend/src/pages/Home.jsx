import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../home.css";
import Navbar from "../components/common/Navbar";
import Footer from "../components/common/Footer";
import Hero from "../components/home/Hero";
import HowItWorks from "../components/home/HowItWorks";
import FeaturedPros from "../components/home/FeaturedPros";
import ProviderCTA from "../components/home/ProviderCTA";
import Services from "../components/home/Services";
import { serviceRequestCategories } from "../services/serviceCatalog";
import { searchProfessionals } from "../services/professionalService";
import { useAuth } from "../context/useAuth";

function Home() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const [area, setArea] = useState("Gulshan");
  const [directory, setDirectory] = useState(null);
  const [retry, setRetry] = useState(0);
  const local = directory?.area === area && directory.retry === retry ? directory : null;

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      const byId = new Map();
      let page = 1;
      let totalPages;
      do {
        const data = await searchProfessionals({ area, view: "home", page, limit: 100 }, controller.signal);
        if (controller.signal.aborted) return;
        for (const pro of data.professionals) byId.set(pro._id, pro);
        totalPages = data.totalPages;
        page += 1;
      } while (page <= totalPages);
      const pros = [...byId.values()].sort((a, b) =>
        (b.rating?.averageRating || 0) - (a.rating?.averageRating || 0) ||
        (b.rating?.reviewCount || 0) - (a.rating?.reviewCount || 0) ||
        (b.completedJobs || 0) - (a.completedJobs || 0)
      );
      setDirectory({ area, retry, pros });
    };
    load().catch(() => {
      if (!controller.signal.aborted) setDirectory({ area, retry, error: true });
    });
    return () => controller.abort();
  }, [area, retry]);

  const search = (query) => {
    const category = serviceRequestCategories.find((name) => name.toLowerCase() === query.toLowerCase());
    const params = new URLSearchParams({ area });
    if (category) params.set("category", category);
    else if (query) params.set("keyword", query);
    navigate(`/professionals?${params}`);
  };

  const selectCategory = (service) => {
    if (isAuthenticated && user?.role === "customer") {
      navigate(`/customer/requests/new?service=${service.id}`);
    } else {
      search(service.category);
    }
  };

  return (
    <div className="app home-page">
      <Navbar area={area} onAreaChange={setArea} />
      <main>
        <Hero area={area} onAreaChange={setArea} onSearch={search} />
        <Services area={area} directory={local} onSelect={selectCategory} />
        <HowItWorks />
        <FeaturedPros area={area} directory={local} onRetry={() => setRetry((value) => value + 1)} />
        <ProviderCTA />
      </main>
      <Footer area={area} />
    </div>
  );
}

export default Home;

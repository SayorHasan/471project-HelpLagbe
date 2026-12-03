
import { useState } from "react";
import "../App.css";
import Navbar from "../components/common/Navbar";
import Footer from "../components/common/Footer";
import Hero from "../components/home/Hero";
import HowItWorks from "../components/home/HowItWorks";
import WhyHelpLagbe from "../components/home/WhyHelpLagbe";
import ProviderCTA from "../components/home/ProviderCTA";
import Services from "../components/home/Services";



const services = [
  { name: "Plumbing", icon: "🔧", description: "Pipes, taps & repairs" },
  { name: "Electrical", icon: "⚡", description: "Wiring & installations" },
  { name: "Cleaning", icon: "✨", description: "Home & office cleaning" },
  { name: "Tutoring", icon: "📚", description: "Personal learning support" },
  { name: "Photography", icon: "📷", description: "Events & portraits" },
  { name: "Driving", icon: "🚗", description: "Personal driving services" },
  { name: "Carpentry", icon: "🪚", description: "Furniture & woodwork" },
  { name: "Painting", icon: "🖌️", description: "Interior & exterior painting" },
];



function Home() {
  const [selectedService, setSelectedService] = useState("");
  const [location, setLocation] = useState("");
  

  const handleSearch = (event) => {
    event.preventDefault();

    if (!selectedService) {
      alert("Please select a service first.");
      return;
    }

    if (!location.trim()) {
      alert("Please enter your location.");
      return;
    }

    // We will connect this search to the backend later.
    alert(`Searching for ${selectedService} services in ${location}`);
  };

  const selectCategory = (serviceName) => {
    setSelectedService(serviceName);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="app">
      <Navbar />
      <main>
        {/* Hero */}
        <Hero
          services={services}
          selectedService={selectedService}
          setSelectedService={setSelectedService}
          location={location}
          setLocation={setLocation}
          handleSearch={handleSearch}
        />

        {/* Services */}
       <Services
          services={services}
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

import {
  Check,
  ClipboardCheck,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Star,
} from "lucide-react";
import { SERVICE_AREAS } from "../../constants/serviceOptions";

function TrustMarquee({ professionals, area }) {
  const areaCount = professionals.filter((professional) =>
    professional.serviceAreas?.includes(area)
  ).length;
  const items = [
    {
      icon: ShieldCheck,
      title: "Profiles reviewed",
      detail: "Providers are approved before appearing",
    },
    {
      icon: MessageCircle,
      title: "Compare quotations",
      detail: "See proposed prices before hiring",
    },
    {
      icon: Star,
      title: "Reviews after completed jobs",
      detail: "Feedback follows a finished booking",
    },
    {
      icon: MapPin,
      title: `${SERVICE_AREAS.length} Dhaka service areas`,
      detail: "Find help in neighborhoods you choose",
    },
    {
      icon: ClipboardCheck,
      title: "Booking history kept",
      detail: "Keep service details together",
    },
  ];
  const areaItem = {
    icon: Check,
    title: areaCount > 0
      ? `${areaCount} verified pro${areaCount === 1 ? "" : "s"} serve ${area}`
      : `Explore professionals in ${area}`,
    detail: "Choose an area to see matching profiles",
  };

  const renderItems = (list, copy = false) => (
    <div className="trust-marquee-track" aria-hidden={copy || undefined}>
      {list.map(({ icon: Icon, title, detail }, index) => (
        <div className="trust-marquee-item" key={`${title}-${index}`}>
          <span className="trust-marquee-icon"><Icon size={17} /></span>
          <span>
            <strong>{title}</strong>
            <small>{detail}</small>
          </span>
        </div>
      ))}
    </div>
  );

  return (
    <section className="trust-marquee" aria-label="How HelpLagbe builds trust">
      <div className="trust-marquee-row">
        {renderItems([areaItem, ...items])}
        {renderItems([areaItem, ...items], true)}
      </div>
      <div className="trust-marquee-row trust-marquee-row-reverse">
        {renderItems([...items].reverse())}
        {renderItems([...items].reverse(), true)}
      </div>
    </section>
  );
}

export default TrustMarquee;

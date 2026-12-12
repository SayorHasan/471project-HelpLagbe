import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  X,
} from "lucide-react";

const formatAmount = (amount) =>
  new Intl.NumberFormat("en-BD", { maximumFractionDigits: 0 }).format(amount);

function getServicePrice(service, professionals, providersLoading) {
  if (providersLoading) return "Checking local prices";

  const amountsByUnit = new Map();
  professionals
    .flatMap((professional) => professional.serviceCharges || [])
    .filter(
      (charge) =>
        charge.category === service.category &&
        Number.isFinite(Number(charge.amount)) &&
        Number(charge.amount) >= 0
    )
    .forEach((charge) => {
      const current = amountsByUnit.get(charge.unit);
      const amount = Number(charge.amount);
      if (current === undefined || amount < current) {
        amountsByUnit.set(charge.unit, amount);
      }
    });

  if (amountsByUnit.size === 0) return "Quote on request";

  return [...amountsByUnit.entries()]
    .map(([unit, amount]) => `From ৳${formatAmount(amount)} / ${unit.replace("per ", "")}`)
    .join(" · ");
}

function ServiceCarousel({
  services,
  professionals,
  providersLoading,
  onSelectService,
}) {
  const carouselRef = useRef(null);
  const dragState = useRef(null);
  const draggedCarousel = useRef(false);
  const [previewService, setPreviewService] = useState(null);
  const [previewProviderCount, setPreviewProviderCount] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!previewService) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setPreviewService(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewService]);

  const scrollCarousel = (direction) => {
    const carousel = carouselRef.current;
    if (!carousel) return;
    const card = carousel.querySelector(".showcase-card");
    const distance = card ? card.getBoundingClientRect().width + 20 : 320;
    carousel.scrollBy({ left: direction * distance, behavior: "smooth" });
  };

  const startDrag = (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    if (event.target.closest("button")) return;
    const carousel = carouselRef.current;
    if (!carousel) return;
    dragState.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      scrollLeft: carousel.scrollLeft,
      moved: false,
    };
    carousel.setPointerCapture(event.pointerId);
  };

  const moveDrag = (event) => {
    const drag = dragState.current;
    const carousel = carouselRef.current;
    if (!drag || !carousel || drag.pointerId !== event.pointerId) return;
    const distance = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(distance) > 5) {
      drag.moved = true;
      setIsDragging(true);
    }
    if (drag.moved) carousel.scrollLeft = drag.scrollLeft - distance;
  };

  const endDrag = (event) => {
    if (!dragState.current || dragState.current.pointerId !== event.pointerId) return;
    draggedCarousel.current = dragState.current.moved;
    dragState.current = null;
    setIsDragging(false);
    if (draggedCarousel.current) {
      window.setTimeout(() => {
        draggedCarousel.current = false;
      }, 0);
    }
  };

  return (
    <section className="section showcase-section" aria-labelledby="showcase-title">
      <div className="container">
        <div className="section-heading showcase-heading">
          <div>
            <span className="section-kicker">POPULAR IN DHAKA</span>
            <h2 id="showcase-title">A good place to start.</h2>
            <p>Browse a service, check provider profiles, and find a fit.</p>
          </div>
          <div className="carousel-controls">
            <button type="button" aria-label="Previous services" onClick={() => scrollCarousel(-1)}>
              <ArrowLeft size={18} />
            </button>
            <button type="button" aria-label="Next services" onClick={() => scrollCarousel(1)}>
              <ArrowRight size={18} />
            </button>
          </div>
        </div>

        <div
          className={`showcase-carousel ${isDragging ? "is-dragging" : ""}`}
          ref={carouselRef}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClickCapture={(event) => {
            if (draggedCarousel.current) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
        >
          {services.map((service, index) => {
            const ServiceIcon = service.icon;
            const matchingProviders = professionals.filter(
              (professional) =>
                professional.serviceCategories?.includes(service.category)
            ).length;

            return (
              <article
                className={`showcase-card showcase-card-${(index % 4) + 1}`}
                key={service.id}
              >
                <div className="showcase-art">
                  <span className="showcase-art-orb showcase-art-orb-one" />
                  <span className="showcase-art-orb showcase-art-orb-two" />
                  <span className="showcase-service-icon" aria-hidden="true">
                    <ServiceIcon size={66} strokeWidth={1.6} />
                  </span>
                  <span className={`showcase-price ${providersLoading ? "home-skeleton" : ""}`}>
                    {providersLoading
                      ? <span className="home-skeleton-copy">Checking local prices</span>
                      : getServicePrice(service, professionals, false)}
                  </span>
                  <span className="showcase-index">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </div>
                <div className="showcase-card-body">
                  <div className="showcase-card-title">
                    <div>
                      <span className="showcase-category">HOME SERVICES</span>
                      <h3>{service.name}</h3>
                    </div>
                    <button
                      type="button"
                      className="showcase-preview-button"
                      aria-label={`Quick preview ${service.name}`}
                      onClick={() => {
                        setPreviewService(service);
                        setPreviewProviderCount(matchingProviders);
                      }}
                    >
                      <ArrowUpRight size={17} />
                    </button>
                  </div>
                  <div className="showcase-card-foot">
                    <span className={`provider-count-dot ${matchingProviders === 0 ? "is-empty" : ""}`} />
                    {providersLoading
                      ? "Checking provider profiles"
                      : matchingProviders > 0
                        ? `${matchingProviders} listed professional${matchingProviders === 1 ? "" : "s"}`
                        : "Request a professional"}
                    <button
                      type="button"
                      onClick={() => onSelectService(service.name)}
                    >
                      Explore <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {previewService && (
        <div
          className="preview-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPreviewService(null);
          }}
        >
          <section
            className="preview-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="preview-title"
          >
            <button
              type="button"
              className="preview-close"
              aria-label="Close preview"
              autoFocus
              onClick={() => setPreviewService(null)}
            >
              <X size={19} />
            </button>
            <span className="preview-drawer-icon">{previewService.icon}</span>
            <span className="section-kicker">SERVICE PREVIEW</span>
            <h2 id="preview-title">{previewService.name}</h2>
            <p>{previewService.description}. Compare verified provider profiles and their listed charges before you choose.</p>
            <div className="preview-detail-row">
              <span>Listed professionals</span>
              <strong>{providersLoading ? "Loading" : previewProviderCount}</strong>
            </div>
            <div className="preview-detail-row">
              <span>Typical listed price</span>
              <strong>{getServicePrice(previewService, professionals, providersLoading)}</strong>
            </div>
            <button
              type="button"
              className="btn btn-primary preview-cta"
              onClick={() => onSelectService(previewService.name)}
            >
              Find {previewService.name.toLowerCase()} pros
              <ArrowUpRight size={17} />
            </button>
          </section>
        </div>
      )}
    </section>
  );
}

export default ServiceCarousel;

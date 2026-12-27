import { useCatalogue } from "../../services/catalogue";
import { T } from "../../Language";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  BadgeCheck,
  BriefcaseBusiness,
  MapPin,
  Search,
  Star,
  X,
} from "lucide-react";
import { searchProfessionals } from "../../services/professionalService";
import { SERVICE_AREAS } from "../../constants/serviceOptions";
import { serviceRequestCategories } from "../../services/serviceCatalog";
import { getImageLink } from "../../services/profileService";
import ServiceAreaMap from "../../components/common/ServiceAreaMap";
import DashboardReturnLink from "../../components/common/DashboardReturnLink";
import ProfessionalKeywordInput from "../../components/common/ProfessionalKeywordInput";
import ProfessionalContactActions from "../../components/common/ProfessionalContactActions";
import useActiveProfessionalBookings from "../../services/useActiveProfessionalBookings";
import "./professional-search.css";

const QUICK_CATEGORIES = [
  "Plumbing",
  "Electrical",
  "Cleaning",
  "AC Repair",
  "Painting",
  "Carpentry",
];

const initials = (name = "") => name.trim().charAt(0).toUpperCase() || "?";

const startingPrice = (charges = []) => {
  if (!Array.isArray(charges) || charges.length === 0) return null;
  const cheapest = charges.reduce((first, second) =>
    second.amount < first.amount ? second : first
  );
  return `৳${Number(cheapest.amount).toLocaleString("en-BD")} / ${cheapest.unit}`;
};

const createInitialFilters = () => {
  const params = new URLSearchParams(window.location.search);
  return {
    keyword: params.get("keyword") || "",
    category: params.get("category") || "",
    area: params.get("area") || "",
    minExperience: params.get("minExperience") || "",
    minRating: params.get("minRating") || "",
    availableNow: params.get("availableNow") === "true" ? "true" : "",
  };
};

export default function FindProfessionals() {
  useCatalogue();
  const { isCustomer, activeBookings } = useActiveProfessionalBookings();
  const [filters, setFilters] = useState(createInitialFilters);
  const [results, setResults] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [selectedProvider, setSelectedProvider] = useState(null);
  const searchRequestId = useRef(0);
  const initialSearchFilters = useRef(filters);

  const runSearch = async (activeFilters = filters, page = 1, append = false) => {
    const requestId = searchRequestId.current + 1;
    searchRequestId.current = requestId;
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError("");

    try {
      const params = Object.fromEntries(
        Object.entries(activeFilters).filter(([, value]) => value !== "")
      );
      params.page = page;
      params.limit = 20;
      const data = await searchProfessionals(params);
      if (searchRequestId.current === requestId) {
        const professionals = data.professionals || [];
        setResults((current) =>
          append ? [...current, ...professionals] : professionals
        );
        setPagination({
          page: data.page || page,
          total: data.total ?? professionals.length,
          totalPages: data.totalPages ?? 1,
        });
      }
    } catch (searchError) {
      if (searchRequestId.current === requestId) {
        setError(
          searchError.response?.data?.message ||
            "Search failed. Please try again."
        );
      }
    } finally {
      if (searchRequestId.current === requestId) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  };

  useEffect(() => {
    let active = true;
    const requestId = searchRequestId.current + 1;
    searchRequestId.current = requestId;
    const params = Object.fromEntries(
      Object.entries(initialSearchFilters.current).filter(
        ([, value]) => value !== ""
      )
    );
    params.page = 1;
    params.limit = 20;

    searchProfessionals(params)
      .then((data) => {
        if (active && searchRequestId.current === requestId) {
          setResults(data.professionals || []);
          setPagination({
            page: data.page || 1,
            total: data.total ?? data.professionals?.length ?? 0,
            totalPages: data.totalPages ?? 1,
          });
        }
      })
      .catch((searchError) => {
        if (active && searchRequestId.current === requestId) {
          setError(
            searchError.response?.data?.message ||
              "Search failed. Please try again."
          );
        }
      })
      .finally(() => {
        if (active && searchRequestId.current === requestId) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedProvider) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setSelectedProvider(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [selectedProvider]);

  const update = (name) => (event) => {
    const value =
      event.target.type === "checkbox"
        ? event.target.checked
          ? "true"
          : ""
        : event.target.value;
    setFilters((previous) => ({ ...previous, [name]: value }));
  };

  const pickCategory = (category) => {
    const next = {
      ...filters,
      category: filters.category === category ? "" : category,
    };
    setFilters(next);
    runSearch(next);
  };

  const onSubmit = (event) => {
    event.preventDefault();
    runSearch();
  };

  return (
    <div className="professional-search-page">
      <header className="professional-search-hero">
        <div className="professional-search-hero-layout">
          <div className="professional-search-hero-copy">
            <span className="professional-search-eyebrow">
              VERIFIED LOCAL EXPERTS
            </span>
            <h1>Find the right professional for the job.</h1>
            <p>
              Compare real experience, customer ratings, service areas, and
              portfolios before you reach out.
            </p>
          </div>
          <DashboardReturnLink />
        </div>
      </header>

      <form className="professional-filter-bar" onSubmit={onSubmit}>
        <div className="professional-search-field">
          <label htmlFor="professional-service-query"><T>Service or skill</T></label>
          <ProfessionalKeywordInput
            id="professional-service-query"
            placeholder="Try plumbing or appliance repair"
            value={filters.keyword}
            onChange={(keyword) => setFilters((previous) => ({ ...previous, keyword }))}
            onSelect={(keyword) => runSearch({ ...filters, keyword })}
          />
        </div>

        <label className="professional-search-field">
          <span><T>Category</T></span>
          <select
            value={filters.category}
            onChange={update("category")}
            aria-label="Service category"
          >
            <option value="">All categories</option>
            {serviceRequestCategories.map((category) => (
                <option value={category} key={category}>
                  {category}
                </option>
              ))}
          </select>
        </label>

        <label className="professional-search-field">
          <span>Dhaka area</span>
          <select
            value={filters.area}
            onChange={update("area")}
            aria-label="Service area"
          >
            <option value="">All service areas</option>
            {SERVICE_AREAS.map((area) => (
              <option value={area} key={area}>
                {area}
              </option>
            ))}
          </select>
        </label>

        <label className="professional-search-field">
          <span>Minimum rating</span>
          <select
            value={filters.minRating}
            onChange={update("minRating")}
            aria-label="Minimum rating"
          >
            <option value="">Any rating</option>
            <option value="3">3+ stars</option>
            <option value="4">4+ stars</option>
            <option value="4.5">4.5+ stars</option>
          </select>
        </label>

        <label className="professional-search-field professional-experience-field">
          <span>Experience</span>
          <input
            type="number"
            min="0"
            max="60"
            placeholder="Min. years"
            value={filters.minExperience}
            onChange={update("minExperience")}
          />
        </label>

        <label className="professional-availability-toggle">
          <input
            type="checkbox"
            checked={filters.availableNow === "true"}
            onChange={update("availableNow")}
          />
          <span>
            <strong>Available now</strong>
            <small>Schedule is clear for the next 30 minutes</small>
          </span>
        </label>

        <button className="professional-search-submit" type="submit" disabled={loading}>
          <Search size={17} />
          {loading ? "Searching" : "Search"}
        </button>
      </form>

      <div className="professional-category-chips" aria-label="Popular categories">
        {QUICK_CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            className={filters.category === category ? "is-active" : ""}
            aria-pressed={filters.category === category}
            onClick={() => pickCategory(category)}
          >
            {category}
          </button>
        ))}
      </div>

      {error && (
        <div className="professional-search-message is-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => runSearch()}>
            <T>Try again</T>
          </button>
        </div>
      )}

      {!error && loading && (
        <div className="professional-search-message" role="status">
          Searching verified professionals…
        </div>
      )}

      {!loading && !error && results.length === 0 && (
        <div className="professional-search-empty">
          <Search size={25} />
          <h2>No professionals match those filters</h2>
          <p>Try a different area or remove a filter.</p>
        </div>
      )}

      {!loading && !error && results.length > 0 && (
        <>
          <div className="professional-results-heading">
            <div>
              <span className="professional-search-eyebrow">YOUR SHORTLIST</span>
              <h2>
                {pagination.total} <T>professional</T>{pagination.total === 1 ? "" : "s"}
              </h2>
            </div>
            {filters.area && (
              <span className="professional-results-area">
                <MapPin size={15} />
                Serving {filters.area}
              </span>
            )}
          </div>

          {filters.area && (
            <ServiceAreaMap area={filters.area} professionals={results} />
          )}

          <div className="professional-results-grid">
            {results.map((provider) => {
              const rating = provider.rating || {};
              const portfolio = Array.isArray(provider.portfolioImages)
                ? provider.portfolioImages.slice(0, 3)
                : [];
              const skills = Array.isArray(provider.skills)
                ? provider.skills.slice(0, 4)
                : [];
              const isAvailableNow = provider.availability?.available === true;
              const experienceYears = Number(provider.experienceYears) || 0;
              const reviewCount = Number(rating.reviewCount) || 0;

              return (
                <article className="professional-result-card" key={provider._id}>
                  <div className="professional-result-header">
                    {provider.profileImage ? (
                      <img
                        className="professional-result-avatar"
                        src={getImageLink(provider.profileImage)}
                        alt=""
                      />
                    ) : (
                      <div className="professional-result-avatar professional-avatar-fallback">
                        {initials(provider.name)}
                      </div>
                    )}
                    <div className="professional-result-identity">
                      <h3>{provider.name}</h3>
                      <span className="professional-verified-badge">
                        <BadgeCheck size={14} />
                        Verified
                      </span>
                    </div>
                    <span
                      className={`professional-open-badge ${
                        isAvailableNow ? "" : "is-unconfirmed"
                      }`}
                      title={provider.availability?.message}
                    >
                      {isAvailableNow ? "Available now" : "Availability unconfirmed"}
                    </span>
                  </div>

                  <div className="professional-rating-line">
                    <Star size={15} fill="currentColor" />
                    <strong>
                      {rating.reviewCount
                        ? Number(rating.averageRating).toFixed(1)
                        : "New"}
                    </strong>
                    <span>
                      {reviewCount
                        ? `${reviewCount} review${reviewCount === 1 ? "" : "s"}`
                        : "No customer reviews yet"}
                    </span>
                    <span className="professional-experience">
                      <BriefcaseBusiness size={14} />
                      {experienceYears
                        ? `${experienceYears} yr${experienceYears === 1 ? "" : "s"} experience`
                        : "Experience not listed"}
                    </span>
                  </div>

                  <div className="professional-result-tags">
                    {(provider.serviceCategories || []).slice(0, 3).map((category) => (
                      <span className="professional-category-tag" key={category}>
                        {category}
                      </span>
                    ))}
                    {(provider.serviceAreas || []).slice(0, 2).map((area) => (
                      <span className="professional-area-tag" key={area}>
                        {area}
                      </span>
                    ))}
                  </div>

                  {skills.length > 0 && (
                    <p className="professional-skill-summary">
                      {skills.join(" · ")}
                    </p>
                  )}

                  {portfolio.length > 0 && (
                    <div className="professional-portfolio-strip" aria-label={`${provider.name}'s portfolio`}>
                      {portfolio.map((image, index) => (
                        <img
                          key={image._id || `${image.imageUrl}-${index}`}
                          src={getImageLink(image.imageUrl)}
                          alt={image.caption || `${provider.name} portfolio example`}
                        />
                      ))}
                    </div>
                  )}

                  <div className="professional-result-footer">
                    <div className="professional-starting-price">
                      <small>Starting rate</small>
                      <strong>{startingPrice(provider.serviceCharges) || "Ask for a quote"}</strong>
                    </div>
                    <button
                      type="button"
                      className="professional-quick-view-button"
                      onClick={() => setSelectedProvider(provider)}
                    >
                      <T>Quick view</T>
                    </button>
                    <Link
                      className="professional-profile-link"
                      to={`/professionals/${provider._id}`}
                    >
                      <T>Full profile</T>
                    </Link>
                  </div>
                  {isCustomer && <ProfessionalContactActions provider={provider} activeBookings={activeBookings}
                    category={filters.category} area={filters.area} />}
                </article>
              );
            })}
          </div>
          {pagination.page < pagination.totalPages && (
            <div className="professional-search-message">
              Showing {results.length} of {pagination.total} professionals
              <button
                type="button"
                onClick={() => runSearch(filters, pagination.page + 1, true)}
                disabled={loadingMore}
              >
                {loadingMore ? "Loading…" : "Load more"}
              </button>
            </div>
          )}
        </>
      )}

      {selectedProvider && (
        <div
          className="professional-quick-view-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedProvider(null);
          }}
        >
          <section
            className="professional-quick-view"
            role="dialog"
            aria-modal="true"
            aria-labelledby="professional-quick-view-title"
          >
            <button
              type="button"
              className="professional-quick-view-close"
              aria-label="Close professional details"
              onClick={() => setSelectedProvider(null)}
            >
              <X size={20} />
            </button>
            <span className="professional-search-eyebrow">PROFESSIONAL SNAPSHOT</span>
            <div className="professional-quick-view-heading">
              {selectedProvider.profileImage ? (
                <img
                  src={getImageLink(selectedProvider.profileImage)}
                  alt=""
                />
              ) : (
                <div>{initials(selectedProvider.name)}</div>
              )}
              <div>
                <h2 id="professional-quick-view-title">{selectedProvider.name}</h2>
                <span className="professional-verified-badge">
                  <BadgeCheck size={14} /> Verified professional
                </span>
              </div>
            </div>
            <div className="professional-quick-view-facts">
              <span>
                <Star size={15} fill="currentColor" />
                {selectedProvider.rating?.reviewCount
                  ? `${Number(selectedProvider.rating.averageRating).toFixed(1)} from ${selectedProvider.rating.reviewCount} ${Number(selectedProvider.rating.reviewCount) === 1 ? "review" : "reviews"}`
                  : "No reviews yet"}
              </span>
              <span>
                <BriefcaseBusiness size={15} />
                {Number(selectedProvider.experienceYears)
                  ? `${selectedProvider.experienceYears} ${
                      Number(selectedProvider.experienceYears) === 1
                        ? "year"
                        : "years"
                    } experience`
                  : "Experience not listed"}
              </span>
              <span>
                <MapPin size={15} />
                {(selectedProvider.serviceAreas || []).join(", ") || "Service area not listed"}
              </span>
            </div>
            {selectedProvider.portfolioImages?.length > 0 && (
              <div className="professional-quick-view-portfolio">
                {selectedProvider.portfolioImages.slice(0, 4).map((image, index) => (
                  <img
                    key={image._id || `${image.imageUrl}-${index}`}
                    src={getImageLink(image.imageUrl)}
                    alt={image.caption || `${selectedProvider.name} portfolio example`}
                  />
                ))}
              </div>
            )}
            <Link
              className="professional-profile-link"
              to={`/professionals/${selectedProvider._id}`}
            >
              <T>View full profile</T>
            </Link>
            {isCustomer && <ProfessionalContactActions provider={selectedProvider} activeBookings={activeBookings}
              category={filters.category} area={filters.area} />}
          </section>
        </div>
      )}
    </div>
  );
}

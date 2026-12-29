import { RecentPros } from "../../components/Business";
import { useCatalogue } from "../../services/catalogue";
import { T } from "../../Language";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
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
import { useAuth } from "../../context/useAuth";
import { PriceRange } from "../../components/customer/CustomerTools";
import { directRequestPath } from "../../utils/professionalContact";
import { formatDateTimeLocalInZone } from "../../utils/timezone";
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
  return `৳${Number(cheapest.amount).toLocaleString("en-BD")} ${cheapest.unit}`;
};

const createInitialFilters = (params = new URLSearchParams(window.location.search)) => {
  return {
    sort: params.get("sort") || "",
    packages: params.get("packages") === "true" ? "true" : "",
    maxPrice: params.get("maxPrice") || "",
    start: params.get("start") || "",
    duration: params.get("start") ? params.get("duration") || "60" : "",
    keyword: params.get("keyword") || "",
    category: params.get("category") || "",
    area: params.get("area") || "",
    minExperience: params.get("minExperience") || "",
    minRating: params.get("minRating") || "",
    availableNow: params.get("availableNow") === "true" ? "true" : "",
  };
};

function ratesFor(provider, filters) {
  return (provider.serviceCharges || []).filter(rate =>
    (!filters.category || rate.category === filters.category) &&
    (!(filters.maxPrice || filters.sort === "price") || (rate.unit === "per job" && rate.amount > 0 &&
      (!filters.maxPrice || rate.amount <= Number(filters.maxPrice))))
  );
}

function ListedPrices({ results, category }) {
  const amounts = results.flatMap(pro => (pro.serviceCharges || [])
    .filter(rate => rate.category === category && rate.unit === "per job" && rate.amount > 0)
    .map(rate => rate.amount));
  if (amounts.length < 2) return null;
  const low = Math.min(...amounts);
  const high = Math.max(...amounts);
  return <div className="directory-prices">
    <strong>{category} · ৳{low.toLocaleString("en-BD")}
      {high !== low && " – ৳" + high.toLocaleString("en-BD")}</strong>
    <small>{amounts.length} <T>listed per-job rates in the results shown. Final quotes may vary.</T></small>
  </div>;
}

function Packages({ provider, filters, canRequest }) {
  const options = provider.servicePackages?.filter(pack =>
    !filters.category || pack.category === filters.category
  );
  if (!options?.length) return null;
  return <details className="directory-packages" open={Boolean(filters.packages)}>
    <summary><T>Service packages</T> ({options.length})</summary>
    {options.map(pack => <section key={pack._id || pack.category + pack.tier}>
      <strong>{pack.category} · {pack.tier}{pack.instant && " · Instant option"}</strong>
      <span>৳{pack.price.toLocaleString("en-BD")} · {pack.minutes} <T>minutes</T></span>
      <p>{pack.scope}</p>
      {filters.start && pack.minutes !== Number(filters.duration) &&
        <small><T>This package has a different duration. Check availability again.</T></small>}
      {canRequest && <Link to={directRequestPath(provider._id, pack.category, filters.area,
        { ...filters, tier: pack.tier })}><T>Request package</T> →</Link>}
    </section>)}
  </details>;
}

export default function FindProfessionals() {
  useCatalogue();
  const { user, loading: restoring } = useAuth();
  const canRequest = !restoring && (!user || user.role === "customer");
  const { isCustomer, activeBookings } = useActiveProfessionalBookings();
  const [, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState(createInitialFilters);
  const [applied, setApplied] = useState(filters);
  const [selectedIds, setSelectedIds] = useState([]);
  const comparison = useRef(null);
  const [results, setResults] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [selectedProvider, setSelectedProvider] = useState(null);
  const selected = selectedIds.map(id => results.find(item => item._id === id)).filter(Boolean);
  const searchRequestId = useRef(0);
  const [initialSearchFilters] = useState(filters);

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
      if (!append) setSearchParams(params, { replace: true });
      params.page = page;
      params.limit = 20;
      const data = await searchProfessionals(params);
      if (searchRequestId.current === requestId) {
        const professionals = data.professionals || [];
        if (!append) {
          setApplied(activeFilters);
          setSelectedIds([]);
        }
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
      Object.entries(initialSearchFilters).filter(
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
  }, [initialSearchFilters]);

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
    setFilters(previous => {
      const next = { ...previous, [name]: value };
      if (name === "start") {
        next.duration = value ? previous.duration || "60" : "";
        if (value) next.availableNow = "";
      }
      if (name === "availableNow" && value) {
        next.start = "";
        next.duration = "";
      }
      if (name === "category" && !value) {
        next.maxPrice = "";
        if (next.sort === "price") next.sort = "";
      }
      return next;
    });
  };

  const pickCategory = (category) => {
    const next = {
      ...filters,
      category: filters.category === category ? "" : category,
    };
    if (!next.category) {
      next.maxPrice = "";
      if (next.sort === "price") next.sort = "";
    }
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
            onSelect={(keyword) => { setFilters({ ...filters, keyword }); runSearch({ ...filters, keyword }); }}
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
          <span><T>Dhaka area</T></span>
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

        <details className="directory-options" open={Boolean(initialSearchFilters.start ||
          initialSearchFilters.sort || initialSearchFilters.maxPrice || initialSearchFilters.minExperience ||
          initialSearchFilters.minRating || initialSearchFilters.availableNow || initialSearchFilters.packages)}>
          <summary><T>Time, budget and more</T> ({[filters.minRating, filters.minExperience, filters.sort,
            filters.maxPrice, filters.start, filters.packages, filters.availableNow].filter(Boolean).length})</summary>
          <div className="directory-fields">
            <label className="professional-search-field">
              <span><T>Minimum rating</T></span>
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
              <span><T>Experience</T></span>
              <input
                type="number"
                min="0"
                max="60"
                placeholder="Min. years"
                value={filters.minExperience}
                onChange={update("minExperience")}
              />
            </label>

            <label className="professional-search-field">
              <span><T>Sort by</T></span>
              <select value={filters.sort} onChange={update("sort")}>
                <option value="">Best match</option>
                <option value="rating">Highest rating</option>
                <option value="reviews">Most reviews</option>
                <option value="price" disabled={!filters.category}>Lowest per-job rate</option>
              </select>
            </label>
            <label className="professional-search-field">
              <span><T>Maximum per job (৳)</T></span>
              <input type="number" min="1" max="999999999" value={filters.maxPrice}
                disabled={!filters.category} placeholder={filters.category ? "Any price" : "Choose category"}
                onChange={update("maxPrice")} />
            </label>
            <label className="professional-search-field directory-start">
              <span><T>Visit time in Dhaka</T></span>
              <input type="datetime-local" value={filters.start} onChange={update("start")}
                min={formatDateTimeLocalInZone(new Date(), "Asia/Dhaka")} />
            </label>
            <label className="professional-search-field">
              <span><T>Visit length</T></span>
              <select value={filters.duration || "60"} disabled={!filters.start} onChange={update("duration")}>
                {[30,60,90,120,180,240,480].map(minutes =>
                  <option key={minutes} value={minutes}>{minutes} min</option>)}
              </select>
            </label>
            <label className="professional-availability-toggle">
              <input type="checkbox" checked={filters.packages === "true"} onChange={update("packages")} />
              <strong><T>Offers packages</T></strong>
            </label>
            <label className="professional-availability-toggle">
              <input
                type="checkbox"
                checked={filters.availableNow === "true"}
                onChange={update("availableNow")}
              />
              <span>
                <strong><T>Available now</T></strong>
                <small><T>Next 30 minutes</T></small>
              </span>
            </label>

          </div>
        </details>
        <button className="professional-search-submit" type="submit" disabled={loading}>
          <Search size={17} />
          <T>{loading ? "Searching" : "Search"}</T>
        </button>
        <button className="directory-clear" type="button" onClick={() => {
          const empty = createInitialFilters(new URLSearchParams());
          setFilters(empty);
          runSearch(empty);
        }}><T>Reset filters</T></button>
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

      {!loading && !error && <div className="directory-context">
        {applied.start && <p><T>Visit time in Dhaka</T> · {applied.start.replace("T"," · ")} · {applied.duration} min (Dhaka).
          {" "}<T>A request does not reserve this time.</T></p>}
        {(applied.maxPrice || applied.sort === "price") &&
          <p><T>Only listed per-job rates are filtered. Packages are priced separately.</T></p>}
        {applied.category && (isCustomer && applied.area
          ? <PriceRange category={applied.category} area={applied.area} />
          : <ListedPrices results={results} category={applied.category} />)}
        {canRequest && applied.category && <Link to={"/customer/requests/new?" + new URLSearchParams({
          category: applied.category, area: applied.area, start: applied.start, duration: applied.duration,
        })}><T>Get quotes for this job</T> →</Link>}
      </div>}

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
          <button type="button" className="directory-clear" onClick={() => {
            const next = { ...createInitialFilters(new URLSearchParams()), category:applied.category, area:applied.area };
            setFilters(next);
            runSearch(next);
          }}><T>Keep service and area only</T></button>
        </div>
      )}

      {!loading && !error && results.length > 0 && (
        <>
          {selected.length > 0 && (
            <div className="pro-compare-bar">
              <strong aria-live="polite">{selected.length}/3 <T>selected</T></strong>
              <button onClick={() => setSelectedIds([])}><T>Clear</T></button>
              <button disabled={selected.length < 2} onClick={() => comparison.current.showModal()}>
                <T>Compare</T>
              </button>
            </div>
          )}
          <dialog className="pro-comparison" ref={comparison} aria-labelledby="compare-title">
            <div className="pro-compare-header">
              <h2 id="compare-title"><T>Compare professionals</T></h2>
              <button onClick={() => comparison.current.close()}><T>Close</T></button>
            </div>
            <div className="pro-compare-grid">
              {selected.map(pro => {
                const rates = ratesFor(pro, applied);
                return <section key={pro._id}>
                  <h3>{pro.name}</h3>
                  <p><T>{pro.availability?.available ? (applied.start ? "Available at selected time" : "Available now") : "Availability unconfirmed"}</T></p>
                  <dl>
                    <dt><T>Customer rating</T></dt>
                    <dd>{pro.rating?.reviewCount ? Number(pro.rating.averageRating).toFixed(1) + " / 5 (" + pro.rating.reviewCount + ")" : <T>New</T>}</dd>
                    <dt><T>Completed jobs</T></dt><dd>{pro.completedJobs ?? "—"}</dd>
                    <dt><T>Years of experience</T></dt><dd>{pro.experienceYears || "—"}</dd>
                    <dt><T>Services</T></dt><dd>{pro.serviceCategories?.join(", ") || "—"}</dd>
                    <dt><T>Service areas</T></dt><dd>{pro.serviceAreas?.join(", ") || "—"}</dd>
                    <dt><T>Listed rates</T></dt>
                    <dd>{rates.length ? rates.map(rate =>
                      <div key={rate.category + rate.unit}>{rate.category} · {startingPrice([rate])}</div>
                    ) : <T>Ask for a quote</T>}</dd>
                  </dl>
                  <Link to={"/professionals/" + pro._id}><T>Full profile</T> →</Link>
                </section>;
              })}
            </div>
          </dialog>
          <div className="professional-results-heading">
            <div>
              <span className="professional-search-eyebrow">YOUR SHORTLIST</span>
              <h2>
                {pagination.total} <T>professional</T>{pagination.total === 1 ? "" : "s"}
              </h2>
            </div>
            {applied.area && (
              <span className="professional-results-area">
                <MapPin size={15} />
                Serving {applied.area}
              </span>
            )}
          </div>

          {applied.area && (
            <ServiceAreaMap area={applied.area} professionals={results} />
          )}

          <div className="professional-results-grid">
            {results.map((provider) => {
              const checked = selectedIds.includes(provider._id);
              const rates = ratesFor(provider, applied);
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
                      <T>{isAvailableNow ? (applied.start ? "Available at selected time" : "Available now") : "Availability unconfirmed"}</T>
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
                    {provider.completedJobs != null &&
                      <span>{provider.completedJobs} <T>completed jobs</T></span>}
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

                  <Packages provider={provider} filters={applied} canRequest={canRequest} />
                  <label className="pro-compare-option">
                    <input type="checkbox" checked={checked} disabled={!checked && selectedIds.length >= 3}
                      onChange={() => setSelectedIds(ids => ids.includes(provider._id)
                        ? ids.filter(id => id !== provider._id) : [...ids, provider._id])} />
                    <T>Compare</T><span className="pro-compare-name"> {provider.name}</span>
                  </label>
                  <div className="professional-result-footer">
                    <div className="professional-starting-price">
                      <small><T>Starting rate</T></small>
                      <strong>{startingPrice(rates) || <T>Ask for a quote</T>}</strong>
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
                  {canRequest && !isCustomer && <Link className="professional-profile-link"
                    to={directRequestPath(provider._id, applied.category, applied.area, applied)}>
                    <T>Sign in to request service</T>
                  </Link>}
                  {isCustomer && <ProfessionalContactActions provider={provider} activeBookings={activeBookings}
                    category={applied.category} area={applied.area} visit={applied} />}
                </article>
              );
            })}
          </div>
          {pagination.page < pagination.totalPages && (
            <div className="professional-search-message">
              Showing {results.length} of {pagination.total} professionals
              <button
                type="button"
                onClick={() => runSearch(applied, pagination.page + 1, true)}
                disabled={loadingMore}
              >
                {loadingMore ? "Loading…" : "Load more"}
              </button>
            </div>
          )}
        </>
      )}

      <RecentPros />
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
              {selectedProvider.completedJobs != null && <span>{selectedProvider.completedJobs} <T>completed jobs</T></span>}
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
              category={applied.category} area={applied.area} visit={applied} />}
          </section>
        </div>
      )}
    </div>
  );
}

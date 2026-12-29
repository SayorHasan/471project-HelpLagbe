import { rememberProfessional } from "../utils/business";
import { useAuth } from "../context/useAuth";
import { Favourite } from "../components/customer/CustomerTools";
import { T } from "../Language";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  BadgeCheck,
  BriefcaseBusiness,
  CalendarDays,
  ChevronLeft,
  Eye,
  Image as ImageIcon,
  MapPin,
  Sparkles,
  Star,
  Wallet,
  Wrench,
} from "lucide-react";
import { getProfessional } from "../services/professionalService";
import { getImageLink } from "../services/profileService";
import DashboardReturnLink from "../components/common/DashboardReturnLink";
import ImageViewer from "../components/common/ImageViewer";
import ProfessionalContactActions from "../components/common/ProfessionalContactActions";
import useActiveProfessionalBookings from "../services/useActiveProfessionalBookings";
import "./professional-profile.css";

const asList = (value) => (Array.isArray(value) ? value : []);
const initials = (name = "") => name.trim().charAt(0).toUpperCase() || "?";

function ProfileState({ children, isError = false }) {
  return (
    <div className="public-professional-page">
      <div className="pp-top-actions">
        <Link className="pp-back-link" to="/professionals">
          <ChevronLeft size={17} aria-hidden="true" />
          <T>Back to professionals</T>
        </Link>
        <DashboardReturnLink />
      </div>
      <div
        className={`pp-state-card${isError ? " is-error" : ""}`}
        role={isError ? "alert" : "status"}
      >
        {children}
      </div>
    </div>
  );
}

export default function ProfessionalProfile() {
  const { id } = useParams();
  const { isCustomer, activeBookings } = useActiveProfessionalBookings();
  const [profileResult, setProfileResult] = useState(null);
  const [openImage, setOpenImage] = useState(null);

  useEffect(() => {
    let active = true;

    getProfessional(id)
      .then((data) => {
        if (active) {
          setProfileResult({
            id,
            professional: data.professional,
            error: "",
          });
        }
      })
      .catch((err) => {
        if (active) {
          setProfileResult({
            id,
            professional: null,
            error:
              err.response?.data?.message ||
              "Could not load this professional's profile.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [id]);

  const currentResult = profileResult?.id === id ? profileResult : null;
  const pro = currentResult?.professional;
  const {user,loading} = useAuth();
  const owner = user?.id || user?._id || "guest";
  useEffect(() => {
    if (!loading && pro) rememberProfessional(owner,pro);
  },[owner,loading,pro]);
  const error = currentResult?.error;

  if (error) {
    return (
      <ProfileState isError>
        <div className="pp-state-icon">
          <BriefcaseBusiness size={22} aria-hidden="true" />
        </div>
        <h1><T>Profile unavailable</T></h1>
        <p>{error}</p>
        <Link className="pp-primary-link" to="/professionals">
          <T>Browse professionals</T>
        </Link>
      </ProfileState>
    );
  }

  if (!pro) {
    return (
      <ProfileState>
        <span className="pp-loading-mark" aria-hidden="true" />
        <h1><T>Loading professional profile</T></h1>
        <p>Getting their services, experience, and work samples ready.</p>
      </ProfileState>
    );
  }

  const categories = asList(pro.serviceCategories);
  const areas = asList(pro.serviceAreas);
  const skills = asList(pro.skills);
  const charges = asList(pro.serviceCharges);
  const portfolio = asList(pro.portfolioImages);
  const reviews = asList(pro.reviews);
  const experienceYears = Number(pro.experienceYears);
  const averageRating = Number(pro.rating?.averageRating) || 0;
  const reviewCount = Number(pro.rating?.reviewCount) || 0;
  const profileViews = Number(pro.profileViews) || 0;
  const memberYear = pro.createdAt ? new Date(pro.createdAt).getFullYear() : null;

  return (
    <main className="public-professional-page">
      <div className="pp-top-actions">
        <Link className="pp-back-link" to="/professionals">
          <ChevronLeft size={17} aria-hidden="true" />
          <T>Back to professionals</T>
        </Link>
        <DashboardReturnLink />
      </div>

      <header className="pp-profile-hero">
        <div className="pp-hero-glow" aria-hidden="true" />
        <div className="pp-profile-identity">
          {pro.profileImage ? (
            <img
              className="pp-avatar"
              src={getImageLink(pro.profileImage)}
              alt={`${pro.name}'s profile`}
            />
          ) : (
            <div className="pp-avatar pp-avatar-fallback" aria-hidden="true">
              {initials(pro.name)}
            </div>
          )}
          <div className="pp-identity-copy">
            <span className="pp-verified-badge">
              <BadgeCheck size={15} aria-hidden="true" />
              Verified professional
            </span>
            <h1>{pro.name}</h1>
            <p className="pp-identity-description">
              Trusted local services, tailored to your needs.
            </p>
            <div className="pp-member-since">
              <CalendarDays size={15} aria-hidden="true" />
              {memberYear ? `Member since ${memberYear}` : "HelpLagbe professional"}
            </div>
          </div>
        </div>

        <div className="pp-profile-stats" aria-label="Professional highlights">
          <div className="pp-stat">
            <span className="pp-stat-icon"><BriefcaseBusiness size={17} /></span>
            <strong>
              {Number.isFinite(experienceYears) && experienceYears > 0
                ? `${experienceYears}+`
                : "—"}
            </strong>
            <span>years experience</span>
          </div>
          <div className="pp-stat">
            <span className="pp-stat-icon"><Wrench size={17} /></span>
            <strong>{categories.length}</strong>
            <span>services offered</span>
          </div>
          <div className="pp-stat pp-stat-rating">
            <span className="pp-stat-icon"><Star size={17} fill="currentColor" /></span>
            <strong>{reviewCount ? averageRating.toFixed(1) : "New"}</strong>
            <span>
              {reviewCount
                ? `${reviewCount} ${reviewCount === 1 ? "review" : "reviews"}`
                : "no ratings yet"}
            </span>
          </div>
          <div className="pp-stat">
            <span className="pp-stat-icon"><Eye size={17} /></span>
            <strong>{profileViews.toLocaleString("en-BD")}</strong>
            <span>profile views</span>
          </div>
          <div className="pp-stat">
            <span className="pp-stat-icon"><ImageIcon size={17} /></span>
            <strong>{portfolio.length}</strong>
            <span>work samples</span>
          </div>
        </div>
      </header>

      <div className="pp-content-grid">
        <div className="pp-main-column">
          <section className="pp-card">
            <div className="pp-section-heading">
              <span className="pp-section-icon"><Wrench size={18} /></span>
              <div>
                <h2><T>Services offered</T></h2>
                <p>Explore the work this professional can help with.</p>
              </div>
            </div>
            {categories.length > 0 ? (
              <div className="pp-chip-list">
                {categories.map((category) => (
                  <span className="pp-chip pp-chip-service" key={category}>
                    {category}
                  </span>
                ))}
              </div>
            ) : (
              <p className="pp-empty-copy">Services have not been added yet.</p>
            )}
          </section>

          <section className="pp-card">
            <div className="pp-section-heading">
              <span className="pp-section-icon"><Sparkles size={18} /></span>
              <div>
                <h2>Skills &amp; expertise</h2>
                <p>Specific skills and experience shared by the professional.</p>
              </div>
            </div>
            {skills.length > 0 ? (
              <div className="pp-chip-list">
                {skills.map((skill) => (
                  <span className="pp-chip pp-chip-skill" key={skill}>
                    {skill}
                  </span>
                ))}
              </div>
            ) : (
              <p className="pp-empty-copy">No additional skills listed yet.</p>
            )}
          </section>

          <section className="pp-card">
            <div className="pp-section-heading">
              <span className="pp-section-icon"><ImageIcon size={18} /></span>
              <div>
                <h2><T>Recent work</T></h2>
                <p>A look at projects from this professional’s portfolio.</p>
              </div>
            </div>
            {portfolio.length > 0 ? (
              <div className="pp-portfolio-grid">
                {portfolio.map((image, index) => (
                  <figure
                    className="pp-portfolio-item"
                    key={image._id || `${image.imageUrl}-${index}`}
                  >
                    <button
                      type="button"
                      className="pp-portfolio-open"
                      onClick={() => setOpenImage(image)}
                      aria-label={`Open work sample ${index + 1}`}
                    >
                      <img
                        src={getImageLink(image.imageUrl)}
                        alt={image.caption || `${pro.name}'s work sample ${index + 1}`}
                        loading="lazy"
                      />
                    </button>
                    {image.caption && <figcaption>{image.caption}</figcaption>}
                  </figure>
                ))}
              </div>
            ) : (
              <div className="pp-portfolio-empty">
                <ImageIcon size={20} aria-hidden="true" />
                <span>Portfolio samples will appear here when available.</span>
              </div>
            )}
          </section>
          <section className="pp-card">
            <div className="pp-section-heading">
              <span className="pp-section-icon"><Star size={18} /></span>
              <div>
                <h2><T>Customer reviews</T></h2>
                <p>{reviewCount ? `${averageRating.toFixed(1)} / 5 · ${reviewCount} reviews` : "No reviews yet"}</p>
              </div>
            </div>
            {reviews.length ? (
              <div className="pp-public-reviews">
                {reviews.map((review) => (
                  <article className="pp-public-review" key={review._id}>
                    <strong>{review.rating} / 5</strong>
                    {review.comment && <p>{review.comment}</p>}
                    <small>{review.customer?.name || "Customer"} · {new Date(review.createdAt).toLocaleDateString("en-GB")}</small>
                  </article>
                ))}
              </div>
            ) : (
              <p className="pp-empty-copy">Reviews will appear after completed bookings.</p>
            )}
          </section>
        </div>

        <aside className="pp-sidebar">
          <section className="pp-card pp-pricing-card">
            <div className="pp-section-heading">
              <span className="pp-section-icon"><Wallet size={18} /></span>
              <div>
                <h2><T>Service rates</T></h2>
                <p>Pricing shared by the professional.</p>
              </div>
            </div>
            {pro.servicePackages?.map(pack=><div className="feature-box" key={pack._id}>
              <strong>{pack.category} · {pack.tier}</strong>
              <span>৳{pack.price.toLocaleString("en-BD")} · {pack.minutes} min</span>
              <p>{pack.scope}</p>
              {isCustomer && <Link to={"/customer/requests/new?"+new URLSearchParams({
                provider:pro._id,category:pack.category,tier:pack.tier,
              })}><T>Request package</T> →</Link>}
            </div>)}
            {charges.length > 0 ? (
              <div className="pp-rate-list">
                {charges.map((charge, index) => (
                  <div
                    className="pp-rate-row"
                    key={`${charge.category}-${charge.unit}-${index}`}
                  >
                    <span>{charge.category}</span>
                    <strong>
                      ৳{Number(charge.amount).toLocaleString("en-BD")}
                      <small> / {charge.unit}</small>
                    </strong>
                  </div>
                ))}
              </div>
            ) : (
              <p className="pp-empty-copy">Contact the professional for a quote.</p>
            )}
            <p className="pp-empty-copy">
              {pro.phone || "Contact shared after booking."}
            </p>
            {isCustomer && <Favourite provider={pro} />}
              {isCustomer && <ProfessionalContactActions provider={pro} activeBookings={activeBookings} />}
            <Link className="pp-primary-link" to="/professionals">
              <T>Explore more professionals</T>
            </Link>
          </section>

          <section className="pp-card pp-areas-card">
            <div className="pp-section-heading">
              <span className="pp-section-icon"><MapPin size={18} /></span>
              <div>
                <h2><T>Service areas</T></h2>
                <p>Areas this professional serves.</p>
              </div>
            </div>
            {areas.length > 0 ? (
              <div className="pp-chip-list">
                {areas.map((area) => (
                  <span className="pp-chip pp-chip-area" key={area}>
                    <MapPin size={13} aria-hidden="true" />
                    {area}
                  </span>
                ))}
              </div>
            ) : (
              <p className="pp-empty-copy">Service areas have not been listed.</p>
            )}
          </section>
        </aside>
      </div>

      {openImage && (
        <ImageViewer
          imageUrl={getImageLink(openImage.imageUrl)}
          caption={openImage.caption}
          onClose={() => setOpenImage(null)}
        />
      )}
    </main>
  );
}

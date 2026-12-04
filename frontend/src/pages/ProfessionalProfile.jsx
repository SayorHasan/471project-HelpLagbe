// frontend/src/pages/ProfessionalProfile.jsx
// MODULE 1: one professional's public profile
import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getProfessional } from "../services/professionalService";
import "./omor-modules.css";

const SERVER = "http://localhost:3000";
const initials = (name = "") => name.trim().charAt(0).toUpperCase() || "?";

export default function ProfessionalProfile() {
  const { id } = useParams();
  const [pro, setPro] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getProfessional(id)
      .then((data) => setPro(data.professional))
      .catch((err) => setError(err.response?.data?.message || "Could not load profile."));
  }, [id]);

  if (error) return <div className="om-page"><div className="om-error">{error}</div></div>;
  if (!pro) return <div className="om-page"><div className="om-loading">Loading profile...</div></div>;

  return (
    <div className="om-page">
      <Link className="om-back" to="/professionals">&larr; Back to search</Link>

      <div className="om-profile-head">
        {pro.profileImage
          ? <img className="om-avatar om-avatar-lg" src={SERVER + pro.profileImage} alt={pro.name} />
          : <div className="om-avatar om-avatar-lg">{initials(pro.name)}</div>}
        <div>
          <h1 className="om-name" style={{ fontSize: 26 }}>{pro.name}<span className="om-verified">Verified</span></h1>
          <p className="om-sub">Member since {new Date(pro.createdAt).getFullYear()}</p>
          <div className="om-stats">
            <div className="om-stat"><strong>{pro.experienceYears}</strong><span>Years experience</span></div>
            <div className="om-stat"><strong>{pro.serviceCategories.length}</strong><span>Services</span></div>
            <div className="om-stat"><strong>{pro.serviceAreas.length}</strong><span>Areas covered</span></div>
          </div>
        </div>
      </div>

      <div className="om-section">
        <h3>Services &amp; areas</h3>
        <div className="om-tags" style={{ marginBottom: 10 }}>
          {pro.serviceCategories.map((c) => <span className="om-tag" key={c}>{c}</span>)}
          {pro.serviceCategories.length === 0 && <span className="om-sub">No services listed yet.</span>}
        </div>
        <div className="om-tags">
          {pro.serviceAreas.map((a) => <span className="om-tag om-tag-gray" key={a}>{a}</span>)}
        </div>
      </div>

      <div className="om-section">
        <h3>Skills</h3>
        <div className="om-tags">
          {pro.skills.map((s) => <span className="om-tag om-tag-gray" key={s}>{s}</span>)}
          {pro.skills.length === 0 && <span className="om-sub">No skills listed yet.</span>}
        </div>
      </div>

      <div className="om-section">
        <h3>Service charges</h3>
        {pro.serviceCharges.length === 0 && <span className="om-sub">Price on request.</span>}
        {pro.serviceCharges.map((c, i) => (
          <div className="om-charge" key={i}>
            <span>{c.category}</span>
            <span className="om-price">{c.amount} Tk <span className="om-sub">/ {c.unit}</span></span>
          </div>
        ))}
      </div>

      <div className="om-section">
        <h3>Portfolio</h3>
        {pro.portfolioImages.length === 0 && <span className="om-sub">No portfolio images yet.</span>}
        <div className="om-portfolio">
          {pro.portfolioImages.map((img, i) => (
            <figure key={i}>
              <img src={SERVER + img.imageUrl} alt={img.caption || "Portfolio work"} />
              {img.caption && <figcaption>{img.caption}</figcaption>}
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}

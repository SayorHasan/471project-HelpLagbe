// frontend/src/pages/ProfessionalProfile.jsx
// MODULE 1: one professional's public profile
import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getProfessional } from "../services/professionalService";

const SERVER = "http://localhost:3000";

export default function ProfessionalProfile() {
  const { id } = useParams();
  const [pro, setPro] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getProfessional(id)
      .then((data) => setPro(data.professional))
      .catch((err) => setError(err.response?.data?.message || "Could not load profile."));
  }, [id]);

  if (error) return <div className="container py-4"><div className="alert alert-danger">{error}</div></div>;
  if (!pro) return <div className="container py-4">Loading...</div>;

  return (
    <div className="container py-4">
      <Link to="/professionals">&larr; Back to search</Link>
      <h2 className="mt-2">{pro.name}</h2>
      <p><strong>Experience:</strong> {pro.experienceYears} years</p>
      <p><strong>Skills:</strong> {pro.skills.join(", ") || "-"}</p>
      <p><strong>Service areas:</strong> {pro.serviceAreas.join(", ") || "-"}</p>

      <h5 className="mt-4">Charges</h5>
      {pro.serviceCharges.length === 0 ? <p>-</p> : (
        <ul>
          {pro.serviceCharges.map((c, i) => (
            <li key={i}>{c.category}: {c.amount} Tk ({c.unit})</li>
          ))}
        </ul>
      )}

      <h5 className="mt-4">Portfolio</h5>
      <div className="row g-2">
        {pro.portfolioImages.map((img, i) => (
          <div className="col-md-3" key={i}>
            <img src={SERVER + img.imageUrl} alt={img.caption} className="img-fluid rounded" />
            <small>{img.caption}</small>
          </div>
        ))}
        {pro.portfolioImages.length === 0 && <p>No portfolio images yet.</p>}
      </div>
    </div>
  );
}

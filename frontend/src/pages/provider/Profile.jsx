import { useCatalogue } from "../../services/catalogue";
import PhoneVerification from "../PhoneVerification";
import { T } from "../../Language";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  BriefcaseBusiness,
  Camera,
  ExternalLink,
  Image,
  Plus,
  Save,
  Star,
  Trash2,
  UserRound,
} from "lucide-react";
 
import { useAuth } from "../../context/useAuth";
import UserAvatar from "../../components/common/UserAvatar";
import {
  getMyProfile,
  updateMyProfile,
  uploadProfilePhoto,
  removeProfilePhoto,
  addPortfolioImage,
  deletePortfolioImage,
  getImageLink,
} from "../../services/profileService";
import { getMyReviews } from "../../services/reviewService";
import { serviceRequestCategories } from "../../services/serviceCatalog";
import { SERVICE_AREAS, CHARGE_UNITS } from "../../constants/serviceOptions";
import LocationPicker from "../../components/customer/LocationPicker";
import "./profile.css";
 
function ProviderProfile() {
  useCatalogue();
  const { updateUser } = useAuth();
 
  const [profile, setProfile] = useState(null);
 
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
 
  const [skillsText, setSkillsText] = useState("");
  const [experienceYears, setExperienceYears] = useState(0);
  const [serviceCategories, setServiceCategories] = useState([]);
  const [selectedAreas, setSelectedAreas] = useState([]);
  const [pinArea, setPinArea] = useState("");
  const excludedPinAreas = useRef(new Set());
  const serviceAreas = pinArea && !selectedAreas.includes(pinArea)
    ? [...selectedAreas, pinArea] : selectedAreas;
  const [serviceLocationCoordinates, setServiceLocationCoordinates] = useState(null);
  const [serviceLocationAddress, setServiceLocationAddress] = useState("");
  const [packages,setPackages] = useState([]);
  const [charges, setCharges] = useState({});
 
  const [portfolioFile, setPortfolioFile] = useState(null);
  const [portfolioCaption, setPortfolioCaption] = useState("");
 
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [reviewSummary, setReviewSummary] = useState({
    averageRating: 0,
    reviewCount: 0,
    reviews: [],
  });
  const [reviewsError, setReviewsError] = useState("");
 
  const showProfile = (data) => {
    setProfile(data);
    setName(data.name || "");
    setPhone(data.phone || "");
    setAddress(data.address || "");
    setSkillsText((data.skills || []).join(", "));
    setExperienceYears(data.experienceYears || 0);
    setServiceCategories(data.serviceCategories || []);
    setSelectedAreas(data.serviceAreas || []);
    setPinArea("");
    setServiceLocationCoordinates(
      data.serviceLocation?.lat != null && data.serviceLocation?.lng != null
        ? {
            lat: Number(data.serviceLocation.lat),
            lng: Number(data.serviceLocation.lng),
          }
        : null
    );
    setServiceLocationAddress("");
 
    const chargeMap = {};
    (data.serviceCharges || []).forEach((charge) => {
      chargeMap[charge.category] = { amount: charge.amount, unit: charge.unit };
    });
    setCharges(chargeMap);
    setPackages(data.servicePackages || []);
  };
 
  useEffect(() => {
    const loadProfile = async () => {
      try {
        const response = await getMyProfile();
        showProfile(response.profile);
      } catch (err) {
        setError(err.response?.data?.message || "Failed to load your profile.");
      } finally {
        setLoading(false);
      }
    };
 
    loadProfile();
  }, []);

  useEffect(() => {
    getMyReviews()
      .then((data) =>
        setReviewSummary({
          averageRating: data.averageRating || 0,
          reviewCount: data.reviewCount || 0,
          reviews: data.reviews || [],
        })
      )
      .catch((err) => {
        setReviewsError(
          err.response?.data?.message || "Failed to load your reviews."
        );
      });
  }, []);
 
  const toggleInList = (list, value) => {
    if (list.includes(value)) {
      return list.filter((item) => item !== value);
    }
    return [...list, value];
  };
 
  const updateCharge = (category, field, value) => {
    const current = charges[category] || { amount: "", unit: "per job" };
    setCharges({ ...charges, [category]: { ...current, [field]: value } });
  };
 
  const handleSave = async (event) => {
    event.preventDefault();
    if (isSaving || uploading) return;
    setIsSaving(true);
    setSaveFeedback(null);
    setError("");
    setSuccess("");
 
    const skills = skillsText
      .split(",")
      .map((skill) => skill.trim())
      .filter((skill) => skill !== "");
 
    const serviceCharges = serviceCategories
      .filter((category) => charges[category] && charges[category].amount !== "")
      .map((category) => ({
        category,
        amount: Number(charges[category].amount),
        unit: charges[category].unit || "per job",
      }));
 
    try {
      const response = await updateMyProfile({
        name,
        phone,
        address,
        skills,
        experienceYears: Number(experienceYears),
        serviceCategories,
        serviceAreas,
        serviceLocation: serviceLocationCoordinates,
        serviceCharges,
        servicePackages:packages.map(item=>({...item,price:Number(item.price),minutes:Number(item.minutes),discountCap:Number(item.discountCap || 0),warrantyDays:Number(item.warrantyDays || 0)})),
      });
 
      const saved = response.profile;
      showProfile(saved);
      // Only persist profile fields used by the UI in the shared auth cache.
      updateUser({
        name: saved.name,
        phone: saved.phone,
        profileImage: saved.profileImage,
        address: saved.address,
        skills: saved.skills,
        experienceYears: saved.experienceYears,
        serviceCategories: saved.serviceCategories,
        serviceAreas: saved.serviceAreas,
        serviceLocation: saved.serviceLocation,
        serviceCharges: saved.serviceCharges,
      });
      setSaveFeedback({
        type: "success",
        message: "Profile details updated successfully.",
      });
    } catch (err) {
      setSaveFeedback({
        type: "error",
        message: err.response?.data?.message ||
          (err.response
            ? "Could not save your profile. Please try again."
            : "Could not reach the server. Check your connection and try again."),
      });
    } finally {
      setIsSaving(false);
    }
  };
 
  const handlePhotoRemove = async () => {
    setSaveFeedback(null);
    setUploading(true);
    setError("");
    setSuccess("");

    try {
      const response = await removeProfilePhoto();
      setProfile(response.profile);
      updateUser({ profileImage: "" });
      setSuccess("Your photo has been removed.");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to remove photo.");
    } finally {
      setUploading(false);
    }
  };

  const handlePhotoChange = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
 
    setSaveFeedback(null);
    setUploading(true);
    setError("");
    setSuccess("");
 
    try {
      const response = await uploadProfilePhoto(file);
      setProfile(response.profile);
      updateUser({ profileImage: response.profile.profileImage });
      setSuccess("Your photo has been updated.");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to upload photo.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };
 
  const handlePortfolioUpload = async () => {
    if (!portfolioFile) {
      setError("Please choose an image first.");
      return;
    }
 
    setSaveFeedback(null);
    setUploading(true);
    setError("");
    setSuccess("");
 
    try {
      const response = await addPortfolioImage(portfolioFile, portfolioCaption);
      setProfile(response.profile);
      setPortfolioFile(null);
      setPortfolioCaption("");
      setSuccess("Portfolio image added.");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to upload image.");
    } finally {
      setUploading(false);
    }
  };
 
  const handlePortfolioDelete = async (imageId) => {
    setSaveFeedback(null);
    setUploading(true);
    setError("");
    setSuccess("");
 
    try {
      const response = await deletePortfolioImage(imageId);
      setProfile(response.profile);
      setSuccess("Portfolio image removed.");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to remove image.");
    } finally {
      setUploading(false);
    }
  };
 
  if (loading) {
    return <div className="provider-profile-page">Loading your profile...</div>;
  }
 
  if (!profile) {
    return (
      <div className="provider-profile-page">
        <div className="pp-alert error">{error}</div>
      </div>
    );
  }
 
  return (
    <div className="provider-profile-page">
      <div className="pp-header">
        <span className="pp-eyebrow">PROVIDER ACCOUNT</span>
        <h1><T>My Profile</T></h1>
        <p>Customers see your skills, services, charges and portfolio.</p>
      </div>
 
      {error && <div className="pp-alert error">{error}</div>}
      {success && <div className="pp-alert success">{success}</div>}
 
      {profile && <PhoneVerification key={profile.phone} />}
      <section className="pp-card pp-top">
        <div className="pp-photo">
          <UserAvatar className="pp-photo-letter" user={profile} />
 
          <label className="pp-photo-button">
            <Camera size={16} />
            {uploading ? "Uploading..." : "Change photo"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoChange}
              disabled={uploading || isSaving}
              hidden
            />
          </label>
          {profile.profileImage && (
            <button
              type="button"
              className="pp-photo-remove"
              onClick={handlePhotoRemove}
              disabled={uploading || isSaving}
            >
              <T>Remove photo</T>
            </button>
          )}
        </div>
 
        <div>
          <h2>{profile.name}</h2>
          <p className="pp-muted">{profile.email}</p>
          <span className={`pp-badge ${profile.providerVerification}`}>
            Verification: {profile.providerVerification}
          </span>
          {profile.providerVerification === "approved" && (
            <Link to={`/professionals/${profile._id}`} className="pp-public-link">
              <ExternalLink size={15} />
              <T>View my public profile</T>
            </Link>
          )}
        </div>
      </section>
 
      <form onSubmit={handleSave} onChange={() => setSaveFeedback(null)}>
        <section className="pp-card">
          <div className="pp-card-heading">
            <UserRound size={20} />
            <h2><T>Personal Information</T></h2>
          </div>
 
          <div className="pp-field">
            <label htmlFor="name"><T>Full name</T></label>
            <input id="name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
 
          <div className="pp-field">
            <label htmlFor="phone"><T>Phone number</T></label>
            <input
              id="phone"
              placeholder="e.g. 01XXXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
 
          <div className="pp-field">
            <label htmlFor="address"><T>Address</T></label>
            <textarea
              id="address"
              rows="2"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
        </section>
 
        <section className="pp-card">
          <div className="pp-card-heading">
            <BriefcaseBusiness size={20} />
            <h2><T>Work Details</T></h2>
          </div>
 
          <div className="pp-field">
            <label htmlFor="skills"><T>Skills (separate with commas)</T></label>
            <input
              id="skills"
              placeholder="e.g. Pipe fitting, Leak repair"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
            />
          </div>
 
          <div className="pp-field">
            <label htmlFor="experienceYears"><T>Years of experience</T></label>
            <input
              id="experienceYears"
              type="number"
              min="0"
              max="60"
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
            />
          </div>
 
          <div className="pp-field">
            <label><T>Service categories</T></label>
            <div className="pp-checkbox-grid">
              {serviceRequestCategories.map((category) => (
                <label key={category} className="pp-checkbox">
                  <input
                    type="checkbox"
                    checked={serviceCategories.includes(category)}
                    onChange={() =>
                      setServiceCategories(toggleInList(serviceCategories, category))
                    }
                  />
                  {category}
                </label>
              ))}
            </div>
          </div>
 
          <div className="pp-field">
            <label><T>Areas you serve</T></label>
            <div className="pp-checkbox-grid">
              {SERVICE_AREAS.map((area) => (
                <label key={area} className="pp-checkbox">
                  <input
                    type="checkbox"
                    checked={serviceAreas.includes(area)}
                    onChange={() => {
                      if (serviceAreas.includes(area)) excludedPinAreas.current.add(area);
                      else excludedPinAreas.current.delete(area);
                      if (area === pinArea) setPinArea("");
                      if (area !== pinArea || selectedAreas.includes(area)) {
                        setSelectedAreas(toggleInList(selectedAreas, area));
                      }
                    }}
                  />
                  {area}
                </label>
              ))}
            </div>
          </div>
 
          <div className="pp-field">
            <label><T>Approximate public service pin</T></label>
            <p className="pp-muted">
              Customers searching your selected areas can see this pin. Choose
              a public landmark or service hub, not your home address.
            </p>
            <LocationPicker
              inputId="service-location-address"
              label="Search an area or place the pin"
              placeholder="Search a public landmark or service hub"
              address={serviceLocationAddress}
              coordinates={serviceLocationCoordinates}
              required={false}
              previewArea={selectedAreas.at(-1)}
              onSelectionStart={() => excludedPinAreas.current.clear()}
              helperText="Customers can see this pin after you save. If you use GPS, move the pin to a nearby public landmark before saving."
              onAddressChange={setServiceLocationAddress}
              onLocationChange={(coordinates, address, detected) => {
                setPinArea(coordinates && !excludedPinAreas.current.has(detected) ? detected : "");
                setSaveFeedback(null);
                setServiceLocationCoordinates(coordinates);
                if (address !== null) setServiceLocationAddress(address);
              }}
            />
          </div>

          <div className="pp-field">
            <label><T>Service charges (BDT)</T></label>
 
            {serviceCategories.length === 0 ? (
              <p className="pp-muted">Tick a service category first.</p>
            ) : (
              serviceCategories.map((category) => (
                <div key={category} className="pp-charge-row">
                  <span>{category}</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="Amount"
                    value={charges[category]?.amount ?? ""}
                    onChange={(e) => updateCharge(category, "amount", e.target.value)}
                  />
                  <select
                    value={charges[category]?.unit || "per job"}
                    onChange={(e) => updateCharge(category, "unit", e.target.value)}
                  >
                    {CHARGE_UNITS.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </div>
              ))
            )}
          </div>
 
          <div className="feature-box">
            <strong><T>Service packages</T></strong>
            <small><T>One package per tier and category. Save Profile publishes your changes.</T></small>
            {packages.map((item,i)=>{
              const change = field=>e=>setPackages(packages.map((p,n)=>n===i?{...p,[field]:e.target.value}:p));
              return <div className="feature-grid" key={i}>
                <label>Category<select required value={serviceCategories.includes(item.category)?item.category:""} onChange={change("category")}>
                  <option value=""><T>Choose service</T></option>
                  {serviceCategories.map(c=><option key={c}>{c}</option>)}
                </select></label>
                <label>Tier<select value={item.tier} onChange={change("tier")}>
                  {["Basic","Standard","Premium"].map(t=><option key={t}>{t}</option>)}
                </select></label>
                <label>Price (৳)<input type="number" min="1" max="10000000" required value={item.price} onChange={change("price")}/></label>
                <label>Minutes<select value={item.minutes} onChange={change("minutes")}>
                  {[...new Set([30,60,90,120,180,240,480,Number(item.minutes)])].map(n=><option key={n}>{n}</option>)}
                </select></label>
                <label className="feature-wide hl-check">
                  <input type="checkbox" checked={!!item.instant} onChange={e=>setPackages(packages.map((p,n)=>n===i?{...p,instant:e.target.checked}:p))} />
                  Allow customers to book this scope immediately during available hours
                </label>
                {item.instant && <>
                  <label>Maximum provider-funded coupon (%)<input type="number" min="0" max="50" value={item.discountCap ?? 0} onChange={change("discountCap")}/></label>
                  <label>Warranty days<input type="number" min="0" max="365" value={item.warrantyDays ?? 0} onChange={change("warrantyDays")}/></label>
                  <small className="feature-wide">Zero disables discounts or warranty. A coupon reduces your agreed price.</small>
                </>}
                <label className="feature-wide">What's included<textarea maxLength={300} required value={item.scope} onChange={change("scope")}/></label>
                <button type="button" onClick={()=>setPackages(packages.filter((_,n)=>n!==i))}><T>Remove</T></button>
              </div>;
            })}
            <button type="button" disabled={!serviceCategories.length || packages.length>=30} onClick={()=>setPackages([...packages,{
              category:serviceCategories[0],tier:"Basic",minutes:60,price:"",scope:"",
            }])}><T>Add package</T></button>
          </div>
          {saveFeedback && (
            <div
              className={`pp-alert ${saveFeedback.type}`}
              role={saveFeedback.type === "error" ? "alert" : "status"}
            >
              {saveFeedback.message}
            </div>
          )}
          <button
            type="submit"
            className="pp-button"
            disabled={isSaving || uploading}
            aria-busy={isSaving}
          >
            <Save size={18} />
            <T>{isSaving ? "Saving..." : "Save Profile"}</T>
          </button>
        </section>
      </form>
 
      <section className="pp-card">
        <div className="pp-card-heading">
          <Image size={20} />
          <h2><T>Portfolio</T></h2>
        </div>
 
        <div className="pp-upload-row">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setPortfolioFile(e.target.files[0] || null)}
          />
          <input
            type="text"
            placeholder="Caption (optional)"
            maxLength="150"
            value={portfolioCaption}
            onChange={(e) => setPortfolioCaption(e.target.value)}
          />
          <button
            type="button"
            className="pp-button"
            onClick={handlePortfolioUpload}
            disabled={uploading || isSaving}
          >
            <Plus size={18} />
            {uploading ? "Uploading..." : "Add Image"}
          </button>
        </div>
 
        {profile.portfolioImages.length === 0 ? (
          <p className="pp-muted">No portfolio images yet. Show customers your past work.</p>
        ) : (
          <div className="pp-portfolio-grid">
            {profile.portfolioImages.map((image) => (
              <div key={image._id} className="pp-portfolio-item">
                <img src={getImageLink(image.imageUrl)} alt={image.caption || "Portfolio"} />
                <div>
                  <span>{image.caption}</span>
                  <button
                    type="button"
                    onClick={() => handlePortfolioDelete(image._id)}
                    disabled={uploading || isSaving}
                    aria-label="Remove image"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
 
      <section className="pp-card">
        <div className="pp-card-heading">
          <Star size={20} />
          <h2><T>Ratings & Reviews</T></h2>
        </div>
        {reviewsError ? (
          <p className="pp-error">{reviewsError}</p>
        ) : reviewSummary.reviewCount === 0 ? (
          <p className="pp-muted">
            No reviews yet. Reviews will appear here after completed jobs.
          </p>
        ) : (
          <div className="pp-reviews">
            <strong className="pp-rating-summary">
              {reviewSummary.averageRating.toFixed(1)} out of 5
              {" · "}
              {reviewSummary.reviewCount}{" "}
              {reviewSummary.reviewCount === 1 ? "review" : "reviews"}
            </strong>

            {reviewSummary.reviews.slice(0, 5).map((review) => (
              <article className="pp-review" key={review._id}>
                <div>
                  {[1, 2, 3, 4, 5].map((value) => (
                    <Star
                      key={value}
                      size={14}
                      fill={value <= review.rating ? "currentColor" : "none"}
                      className={
                        value <= review.rating
                          ? "pp-review-star-active"
                          : "pp-review-star"
                      }
                    />
                  ))}
                </div>
                {review.comment && <p>{review.comment}</p>}
                <small>
                  {review.customer?.name || "Customer"} ·{" "}
                  {new Date(review.createdAt).toLocaleDateString("en-GB")}
                </small>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
 
export default ProviderProfile;

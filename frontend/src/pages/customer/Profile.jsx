import { SavedPlaces } from "../../components/customer/CustomerTools";
import PhoneVerification from "../PhoneVerification";
import { T } from "../../Language";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CalendarDays,
  Camera,
  Mail,
  Pencil,
  Phone,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from "lucide-react";

import { useAuth } from "../../context/useAuth";
import UserAvatar from "../../components/common/UserAvatar";
import {
  getCustomerProfile,
  updateCustomerProfile,
  uploadProfilePhoto,
  removeProfilePhoto,
} from "../../services/profileService";
import { getMyCustomerReviews } from "../../services/reviewService";
import "./profile.css";

const validatePhone = (phone) => {
  const digits = phone.replace(/\D/g, "");
  const compactPhone = phone.replace(/[\s()-]/g, "");
  let parenthesisDepth = 0;
  for (const character of phone) {
    if (character === "(") parenthesisDepth += 1;
    if (character === ")") parenthesisDepth -= 1;
    if (parenthesisDepth < 0) return false;
  }

  return (
    /^\+?\d+$/.test(compactPhone) &&
    parenthesisDepth === 0 &&
    digits.length >= 7 &&
    digits.length <= 15
  );
};

const formatAccountDate = (date) => {
  if (!date) return "Not available";
  const value = new Date(date);
  if (Number.isNaN(value.getTime())) return "Not available";
  return value.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

function Profile() {
  const { updateUser, clearAuthentication } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [reviewSummary, setReviewSummary] = useState(null);
  const [reviewsError, setReviewsError] = useState("");

  useEffect(() => {
    let active = true;
    getMyCustomerReviews()
      .then((data) => {
        if (active) setReviewSummary(data);
      })
      .catch((err) => {
        if (active) setReviewsError(err.response?.data?.message || "Unable to load reviews.");
      });
    return () => { active = false; };
  }, []);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
  });
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getCustomerProfile()
      .then(({ user: customer }) => {
        if (!active) return;
        setProfile(customer);
        setFormData({
          name: customer.name || "",
          email: customer.email || "",
          phone: customer.phone || "",
        });
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              "Unable to load your profile. Please try again."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
    setError("");
    setSuccess("");
  };

  const handleEdit = () => {
    setFormData({
      name: profile.name || "",
      email: profile.email || "",
      phone: profile.phone || "",
    });
    setError("");
    setSuccess("");
    setEditing(true);
  };

  const handleCancelEdit = () => {
    setFormData({
      name: profile.name || "",
      email: profile.email || "",
      phone: profile.phone || "",
    });
    setEditing(false);
    setError("");
  };

  // A photo change updates the signed-in user in AuthContext right away, so the
  // sidebar, header and navbar show it without a reload.
  const savePhotoChange = async (request, successMessage, failureMessage) => {
    setPhotoBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await request();
      setProfile((current) => ({ ...current, profileImage: response.profile.profileImage }));
      updateUser({ profileImage: response.profile.profileImage });
      setSuccess(successMessage);
    } catch (requestError) {
      setError(requestError.response?.data?.message || failureMessage);
    } finally {
      setPhotoBusy(false);
    }
  };

  const handlePhotoChange = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    await savePhotoChange(
      () => uploadProfilePhoto(file),
      "Your photo has been updated.",
      "Failed to upload photo."
    );
  };

  const handlePhotoRemove = () =>
    savePhotoChange(
      removeProfilePhoto,
      "Your photo has been removed.",
      "Failed to remove photo."
    );

  const handleSubmit = async (event) => {
    event.preventDefault();
    const name = formData.name.trim();
    const email = formData.email.trim().toLowerCase();
    const phone = formData.phone.trim();

    if (!name) {
      setError("Name is required.");
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!validatePhone(phone)) {
      setError("Enter a phone number with 7 to 15 digits.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");
      const response = await updateCustomerProfile({ name, email, phone });
      if (response.requiresEmailVerification) {
        clearAuthentication();
        navigate(`/verify-email?email=${encodeURIComponent(response.user.email)}`);
        return;
      }
      setProfile(response.user);
      setFormData({
        name: response.user.name,
        email: response.user.email,
        phone: response.user.phone,
      });
      updateUser(response.user);
      setEditing(false);
      setSuccess("Your profile has been updated.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to save your profile. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="customer-profile-loading">Loading your profile...</div>;
  }

  return (
    <div className="customer-profile-page">
      <section className="customer-profile-heading">
        <div>
          <span className="dashboard-eyebrow">CUSTOMER WORKSPACE</span>
          <h1><T>My Profile</T></h1>
          <p>View and update the contact details on your account.</p>
        </div>
        <div className="customer-welcome-actions">
          <Link to="/professionals" className="profile-secondary-button">
            <Search size={16} />
            <T>Find a professional</T>
          </Link>
          {!editing && profile && (
            <button
              type="button"
              className="customer-primary-button"
              onClick={handleEdit}
            >
              <Pencil size={16} />
              <T>Edit Profile</T>
            </button>
          )}
        </div>
      </section>

      {profile && <SavedPlaces />}
              {profile && <PhoneVerification key={profile.phone} />}
      {error && <div className="customer-profile-message profile-error" role="alert">{error}</div>}
      {success && <div className="customer-profile-message profile-success" role="status">{success}</div>}

      {!profile && !error ? (
        <div className="customer-profile-message profile-error">
          Profile information is unavailable.
        </div>
      ) : profile ? (
        <section className="customer-profile-card">
          <div className="customer-profile-card-heading">
            <div className="customer-profile-photo">
              <UserAvatar className="customer-profile-avatar" user={profile} />
              <div className="customer-profile-photo-actions">
                <label className="customer-profile-photo-button">
                  <Camera size={14} />
                  {photoBusy ? "Saving..." : "Change photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoChange}
                    disabled={photoBusy}
                    hidden
                  />
                </label>
                {profile.profileImage && (
                  <button
                    type="button"
                    className="customer-profile-photo-remove"
                    onClick={handlePhotoRemove}
                    disabled={photoBusy}
                  >
                    <Trash2 size={14} />
                    <T>Remove</T>
                  </button>
                )}
              </div>
            </div>
            <div>
              <span className="customer-profile-eyebrow">ACCOUNT DETAILS</span>
              <h2>{profile.name}</h2>
              <span className="customer-profile-role">
                <ShieldCheck size={14} />
                {profile.role}
              </span>
            </div>
          </div>

          {editing ? (
            <form className="customer-profile-form" onSubmit={handleSubmit}>
              <div className="customer-profile-field">
                <label htmlFor="profile-name"><UserRound size={15} /><T>Full name</T></label>
                <input
                  id="profile-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  value={formData.name}
                  onChange={handleChange}
                  maxLength={80}
                  required
                />
              </div>
              <div className="customer-profile-field">
                <label htmlFor="profile-email"><Mail size={15} /><T>Email address</T></label>
                <input
                  id="profile-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={formData.email}
                  onChange={handleChange}
                  maxLength={254}
                  required
                />
              </div>
              <div className="customer-profile-field">
                <label htmlFor="profile-phone"><Phone size={15} /><T>Phone number</T></label>
                <input
                  id="profile-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  value={formData.phone}
                  onChange={handleChange}
                  maxLength={30}
                  placeholder="+880 1XXX-XXXXXX"
                  required
                />
                <span>Use 7 to 15 digits; spaces, +, parentheses, and hyphens are accepted.</span>
              </div>
              <div className="customer-profile-actions">
                <button
                  type="button"
                  className="profile-secondary-button"
                  onClick={handleCancelEdit}
                  disabled={saving}
                >
                  <X size={16} /> <T>Cancel</T>
                </button>
                <button
                  type="submit"
                  className="customer-primary-button"
                  disabled={saving}
                >
                  <Save size={16} />
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          ) : (
            <div className="customer-profile-details">
              <div className="customer-profile-detail">
                <Mail size={18} />
                <div><span><T>Email address</T></span><strong>{profile.email}</strong></div>
              </div>
              <div className="customer-profile-detail">
                <Phone size={18} />
                <div><span><T>Phone number</T></span><strong>{profile.phone || "Not provided"}</strong></div>
              </div>
              <div className="customer-profile-detail">
                <ShieldCheck size={18} />
                <div><span>Account role</span><strong>{profile.role}</strong></div>
              </div>
              <div className="customer-profile-detail">
                <CalendarDays size={18} />
                <div><span>Member since</span><strong>{formatAccountDate(profile.createdAt)}</strong></div>
              </div>
            </div>
          )}
        </section>
      ) : null}

      <section className="customer-profile-card customer-reviews-card">
        <h2>Ratings &amp; Reviews</h2>
        {reviewsError ? (
          <p role="alert">{reviewsError}</p>
        ) : !reviewSummary ? (
          <p>Loading reviews...</p>
        ) : reviewSummary.reviewCount === 0 ? (
          <p>No reviews received yet.</p>
        ) : (
          <>
            <p className="customer-review-summary">
              {Number(reviewSummary.averageRating).toFixed(1)} / 5 · {reviewSummary.reviewCount} reviews
            </p>
            {reviewSummary.reviews.map((review) => (
              <article className="customer-received-review" key={review._id}>
                <strong>{review.rating} / 5</strong>
                {review.comment && <p>{review.comment}</p>}
                <small>{review.provider?.name || "Provider"} · {formatAccountDate(review.createdAt)}</small>
              </article>
            ))}
          </>
        )}
      </section>
    </div>
  );
}

export default Profile;

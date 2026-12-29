import api from "../../services/api";
import { useCatalogue } from "../../services/catalogue";
import { SavedPlaces, PriceRange } from "../../components/customer/CustomerTools";
import { T } from "../../Language";
import { useEffect, useRef, useState } from "react";
import { useNavigate, Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  ClipboardList,
  Send,
  ShieldCheck,
  Plus,
  X,
  UploadCloud,
} from "lucide-react";
 
import LocationPicker from "../../components/customer/LocationPicker";
import {
  cancelServiceRequest,
  createServiceRequest,
  getMyServiceRequests,
  updateServiceRequest,
} from "../../services/serviceRequestService";
import {
  customerServices,
  serviceRequestCategories,
} from "../../services/serviceCatalog";
import { SERVICE_AREAS } from "../../constants/serviceOptions";
import { getImageLink } from "../../services/profileService";
import { getProfessional } from "../../services/professionalService";
import {
  dateTimeLocalInZoneToISO,
  formatDateTimeLocalInZone,
} from "../../utils/timezone";
import "./create-request.css";
 
const REQUEST_TIMEZONE = "Asia/Dhaka";

const getMinDateTime = () => {
  return formatDateTimeLocalInZone(new Date(), REQUEST_TIMEZONE);
};
 
const toLocalDateTime = (date) => {
  return formatDateTimeLocalInZone(date, REQUEST_TIMEZONE);
};
 
const emptyForm = (service) => ({
  title: service?.name || "",
  category: service?.category || "",
  description: "",
  address: "",
  coordinates: null,
  area: "",
  customArea: null,
  preferredStart: "",
  estimatedDurationMinutes: "60",
  budget: "",
  referenceImages: [],
});
 
function CreateRequest() {
  const catalogue = useCatalogue();
  const navigate = useNavigate();
  const { requestId } = useParams();
  const isEditing = Boolean(requestId);
  const [searchParams] = useSearchParams();
  const targetId = isEditing ? "" : searchParams.get("provider") || "";
  const suggestedTier = searchParams.get("tier");
  const suggestedCategory = searchParams.get("category") || "";
  const suggestedArea = searchParams.get("area") || "";
  const [directProvider, setDirectProvider] = useState(null);
  const selectedService = customerServices.find(
    (service) => service.id === searchParams.get("service")
  );
  const [formData, setFormData] = useState(() => {
    const initial = emptyForm(selectedService);
    if (isEditing) return initial;
    if (serviceRequestCategories.includes(suggestedCategory)) initial.category = suggestedCategory;
    if (SERVICE_AREAS.includes(suggestedArea)) initial.area = suggestedArea;
    const start = searchParams.get("start");
    const duration = searchParams.get("duration");
    if (start && start > getMinDateTime() && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(start)) {
      initial.preferredStart = start;
      if (["30","60","90","120","180","240","480"].includes(duration)) {
        initial.estimatedDurationMinutes = duration;
      }
    }
    return initial;
  });
  const [interval,setIntervalDays] = useState(0);
  const [visits,setVisits] = useState(2);
  const [tier,setTier] = useState("");
  const repeatDays = !isEditing && !formData.urgent ? interval : 0;
  const options = directProvider?.servicePackages?.filter(p=>p.category===formData.category) || [];
  const pack = options.find(p=>p.tier===tier && p.price===Number(formData.budget) && p.minutes===Number(formData.estimatedDurationMinutes));
  const [instant, setInstant] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [preview, setPreview] = useState(null);
  const [checking, setChecking] = useState(false);
  const eligible = pack?.instant && !repeatDays && !isEditing && catalogue.instantEnabled !== false &&
    formData.description.trim() === pack.scope;
  const code = catalogue.couponsEnabled !== false && pack?.discountCap ? coupon.trim().toUpperCase() : "";
  const termsKey = JSON.stringify([targetId,pack?.category,pack?.tier,pack?.price,pack?.minutes,pack?.scope,code]);
  const discount = preview?.key === termsKey ? preview.pricing.discount : 0;
  const total = pack?.price - discount;
  async function checkCoupon() {
    setChecking(true);
    setError("");
    try {
      const { data } = await api.post("/business/preview",{providerId:targetId,category:pack.category,tier:pack.tier,code});
      setPreview({...data,key:termsKey});
    } catch (err) {
      setPreview(null);
      setError(err.response?.data?.message || "Coupon unavailable.");
    } finally { setChecking(false); }
  }
  const [loading, setLoading] = useState(isEditing || Boolean(targetId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [imageError, setImageError] = useState("");
  const [hasOffers, setHasOffers] = useState(false);
  const [referenceFiles, setReferenceFiles] = useState([]);
  const [draggingImages, setDraggingImages] = useState(false);
  const imageInputRef = useRef(null);
  const [pinVersion, setPinVersion] = useState(0);
  const manualArea = useRef(false);
  const errorRef = useRef(null);

  useEffect(() => {
    if (error && errorRef.current) {
      errorRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [error]);
 
  useEffect(() => {
    if (!targetId) return undefined;
    let active = true;
    getProfessional(targetId)
      .then(({ professional }) => {
        if (!active) return;
        setDirectProvider(professional);
        const choice = professional.servicePackages?.find(p=>p.tier===suggestedTier && p.category===suggestedCategory);
        setTier(choice?.tier || "");
        setFormData((previous) => ({
          ...previous,
          ...(choice && {description:choice.scope,budget:String(choice.price),estimatedDurationMinutes:String(choice.minutes)}),
          category: professional.serviceCategories?.includes(suggestedCategory)
            ? suggestedCategory : professional.serviceCategories?.length === 1
              ? professional.serviceCategories[0] : "",
          area: professional.serviceAreas?.includes(suggestedArea)
            ? suggestedArea : professional.serviceAreas?.length === 1
              ? professional.serviceAreas[0] : "",
        }));
      })
      .catch((loadError) => {
        if (active) {
          setDirectProvider(null);
          setError(loadError.response?.data?.message || "Selected professional is unavailable. Return to search.");
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [targetId, suggestedCategory, suggestedArea, suggestedTier]);

  useEffect(() => {
    if (!requestId) return undefined;
    let active = true;
    getMyServiceRequests()
      .then(({ serviceRequests = [] }) => {
        const request = serviceRequests.find(
          (item) => item.requestId === requestId
        );
        if (!request) throw new Error("Service request not found.");
        if (request.status !== "active") {
          throw new Error("Only active service requests can be edited.");
        }
        if (!active) return;
        const savedDateHasPassed = new Date(request.preferredStart) <= new Date();
        setFormData({
          title: request.title || "",
          category: request.category || "",
          description: request.description || "",
          address: request.address || "",
          coordinates: request.coordinates || null,
          area: request.area || "",
          customArea: request.customArea || null,
          preferredStart: savedDateHasPassed
            ? ""
            : toLocalDateTime(request.preferredStart),
          estimatedDurationMinutes: String(
            request.estimatedDurationMinutes || 60
          ),
          budget: request.budget == null ? "" : String(request.budget),
          referenceImages: request.referenceImages || [],
        });
        setDirectProvider(request.targetProvider || null);
        setReferenceFiles([]);
        setHasOffers(request.quotationCount > 0);
        if (savedDateHasPassed) {
          setError(
            "The preferred date of this request has already passed. Please choose a new date and time before saving."
          );
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              requestError.message ||
              "Unable to load this service request."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
 
    return () => {
      active = false;
    };
  }, [requestId]);
 
  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
  };
 
  const setReferenceImage = (index, value) => {
    setFormData((previous) => {
      const referenceImages = [...previous.referenceImages];
      referenceImages[index] = value;
      return { ...previous, referenceImages };
    });
  };
 
  const addReferenceFiles = (files) => {
    setImageError("");
    if (formData.referenceImages.filter(Boolean).length + referenceFiles.length + files.length > 5) {
      setImageError("You can attach a maximum of 5 reference images.");
      return;
    }
 
    const acceptedTypes = ["image/jpeg", "image/png", "image/webp"];
    const invalidFile = files.find(
      (file) =>
        !acceptedTypes.includes(file.type) ||
        file.size === 0 ||
        file.size > 1024 * 1024
    );
    if (invalidFile) {
      setImageError(
        "Choose JPEG, PNG, or WebP images no larger than 1 MB each."
      );
      return;
    }
 
    setReferenceFiles((previous) => [...previous, ...files]);
  };

  const handleReferenceFiles = (event) => {
    const input = event.currentTarget;
    addReferenceFiles(Array.from(input.files || []));
    input.value = "";
  };

  const handleImageDrop = (event) => {
    event.preventDefault();
    setDraggingImages(false);
    addReferenceFiles(Array.from(event.dataTransfer.files || []));
  };
 
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (targetId && directProvider?._id !== targetId) {
      setError("Selected professional is unavailable. Return to search.");
      return;
    }
    if (formData.customArea !== null && !formData.customArea.trim()) {
      setError("Enter your area name.");
      return;
    }
    if (
      !formData.category.trim() ||
      !formData.address.trim() ||
      !formData.coordinates ||
      !formData.area ||
      !formData.preferredStart ||
      !formData.description.trim()
    ) {
      setError(
        "Service category, a selected map location and service area, preferred date and time, and job description are required."
      );
      return;
    }

    let preferredStart;
    try {
      preferredStart = dateTimeLocalInZoneToISO(
        formData.preferredStart,
        REQUEST_TIMEZONE
      );
    } catch (timeError) {
      setError(timeError.message || "Enter a valid preferred date and time.");
      return;
    }

    if (new Date(preferredStart) <= new Date()) {
      setError("The preferred date and time must be in the future.");
      return;
    }
 
    try {
      setSaving(true);
      setError("");
 
      const requestData = {
        title: formData.title.trim(),
        category: formData.category.trim(),
        description: formData.description.trim(),
        address: formData.address.trim(),
        coordinates: formData.coordinates,
        area: formData.area || undefined,
        customArea: formData.customArea?.trim() || "",
        preferredStart,
        estimatedDurationMinutes: Number(formData.estimatedDurationMinutes) || 60,
        referenceImages: formData.referenceImages
          .map((image) => image.trim())
          .filter(Boolean),
        referenceFiles,
      };
      if (formData.budget !== "") {
        requestData.budget = Number(formData.budget);
      } else if (isEditing) {
        requestData.budget = null;
      }
 
      if (isEditing) {
        await updateServiceRequest(requestId, requestData);
      } else {
        requestData.urgent = Boolean(formData.urgent);
        if (targetId) requestData.targetProvider = targetId;
        if (repeatDays) requestData.repeat = {days:repeatDays,count:visits};
        if (pack) {
          requestData.packageTier=pack.tier;
          requestData.packageScope=pack.scope;
        }
        if (instant) {
          if (!eligible || (code && !discount)) {
            setError("Review the package and apply or clear the coupon first.");
            return;
          }
          if (!window.confirm("Confirm this booking for ৳" + total.toLocaleString("en-BD") + " at " + formData.preferredStart.replace("T"," ") + " (Dhaka)?")) return;
          Object.assign(requestData, {instant:true, coupon:code, expectedPrice:total, expectedWarranty:pack.warrantyDays || 0});
        }
        const result = await createServiceRequest(requestData);
        if (result.booking?._id) {
          navigate("/customer/bookings/"+result.booking._id);
          return;
        }
      }
      navigate("/customer/requests");
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          `Unable to ${isEditing ? "update" : "create"} your service request. Please try again.`
      );
    } finally {
      setSaving(false);
    }
  };
 
  const handleCancelRequest = async () => {
    const confirmed = window.confirm(
      "Cancel this service request? Professionals will no longer be able to send quotations."
    );
    if (!confirmed) return;
 
    try {
      setSaving(true);
      setError("");
      await cancelServiceRequest(requestId);
      navigate("/customer/requests");
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to cancel this service request."
      );
    } finally {
      setSaving(false);
    }
  };
 
  if (loading) {
    return <div className="customer-empty-state">Loading service request...</div>;
  }
 
  const selectedProvider = isEditing ? directProvider : targetId ? directProvider : null;
  const categoryOptions = selectedProvider
    ? serviceRequestCategories.filter((category) => selectedProvider.serviceCategories?.includes(category))
    : serviceRequestCategories;
  const areaOptions = selectedProvider
    ? SERVICE_AREAS.filter((area) => selectedProvider.serviceAreas?.includes(area))
    : SERVICE_AREAS;
  const directUnavailable = Boolean(targetId && selectedProvider?._id !== targetId);

  return (
    <div className="create-request-page">
      <div className="create-request-topbar">
        <Link to="/customer/requests" className="request-back-link">
          <ArrowLeft size={17} />
          <T>Back to My Requests</T>
        </Link>
        <span className="request-step-label">
          <span className="request-step-dot" />
          {isEditing ? "EDIT SERVICE REQUEST" : "NEW SERVICE REQUEST"}
        </span>
      </div>
 
      <div className="create-request-layout">
        <main className="create-request-main">
          <div className="request-form-heading">
            <div>
              <span className="request-form-eyebrow">REQUEST DETAILS</span>
              <h2>{isEditing ? "Edit your request" : selectedProvider ? "Request a professional" : "Create your request"}</h2>
              <p>Category, a pinned map location, service area, date and description are required.</p>
            </div>
            <div className="request-form-heading-icon"><ClipboardList size={25} /></div>
          </div>
 
          <form className="create-request-form" onSubmit={handleSubmit}>
            {selectedProvider && (
              <div className="request-target-note">
                <strong>Direct request to {selectedProvider.name}</strong>
                <span>Only this professional can see this request and send a quotation.</span>
              </div>
            )}
            {error && (
              <div className="request-form-error" role="alert" ref={errorRef}>
                {error}
              </div>
            )}
            {isEditing && hasOffers && (
              <div
                className="request-form-notice"
                style={{
                  marginBottom: "16px",
                  padding: "12px 14px",
                  border: "1px solid #fcd34d",
                  borderRadius: "10px",
                  background: "#fffbeb",
                  color: "#92400e",
                  fontSize: "13px",
                }}
              >
                Professionals have already sent offers for this request. If you
                change the date, duration, location, category, description or
                budget, those offers will be removed, the professionals will be
                notified, and they can send new offers. Changing only the title or
                photos keeps the offers.
              </div>
            )}
 
            <section className="request-form-section">
              <div className="request-form-section-title">
                <span>01</span>
                <div><h3><T>Service information</T></h3><p>Describe the work you need done.</p></div>
              </div>
              <div className="request-form-field">
                <label htmlFor="title"><T>Short title (optional)</T></label>
                <input
                  id="title"
                  name="title"
                  type="text"
                  placeholder="e.g. Bathroom tap repair"
                  value={formData.title}
                  onChange={handleChange}
                  maxLength={120}
                />
              </div>
              <div className="request-form-field">
                <span className="request-category-label" id="category-label">
                  Choose a category
                </span>
                <div
                  className="request-category-options"
                  role="group"
                  aria-labelledby="category-label"
                >
                  {categoryOptions.map((category) => (
                    <button
                      type="button"
                      key={category}
                      className={`request-category-option ${
                        formData.category === category ? "is-selected" : ""
                      }`}
                      aria-pressed={formData.category === category}
                      onClick={() =>
                        setFormData((previous) => ({
                          ...previous,
                          category,
                          title:
                            previous.title ||
                            customerServices.find(
                              (service) => service.category === category
                            )?.name ||
                            "",
                        }))
                      }
                    >
                      {category}
                    </button>
                  ))}
                </div>
              </div>
              <div className="request-form-field">
                <label htmlFor="description"><T>Job description</T></label>
                <textarea
                  id="description"
                  name="description"
                  placeholder="Explain what needs to be fixed or completed."
                  value={formData.description}
                  onChange={handleChange}
                  rows={4}
                  maxLength={2000}
                  required
                />
                <span className="request-field-hint">Include details that help professionals understand your task.</span>
              </div>
            </section>
 
            <div className="request-form-divider" />
 
            <section className="request-form-section">
              <div className="request-form-section-title">
                <span>02</span>
                <div><h3>Location &amp; schedule</h3><p>Where and when should the service happen?</p></div>
              </div>
              <p className="request-field-hint" role="note">
                Bookings must start and finish within the provider&apos;s working
                hours on the same calendar day. Each quotation shows that
                provider&apos;s working window for your selected day.
              </p>
              {!isEditing && <label className="visit-actions visit-urgent">
                <input type="checkbox" checked={!!formData.urgent} style={{ width: "auto" }}
                  onChange={e => setFormData({ ...formData, urgent: e.target.checked })} />
                <T>Urgent repair</T>
              </label>}
              <SavedPlaces form={formData} areas={areaOptions} apply={pin => {
                manualArea.current = true;
                setPinVersion(version => version + 1);
                setFormData(previous => ({ ...previous, ...pin, customArea: pin.customArea || null }));
              }} />

              <LocationPicker key={pinVersion}
                address={formData.address}
                coordinates={formData.coordinates}
                onAddressChange={(address) =>
                  setFormData((previous) => ({ ...previous, address }))
                }
                previewArea={formData.area}
                onSelectionStart={() => { manualArea.current = false; }}
                onLocationChange={(coordinates, address, detected) => {
                  const updateArea = coordinates && !manualArea.current;
                  setFormData((previous) => ({
                    ...previous,
                    coordinates,
                    ...(updateArea ? { area: areaOptions.includes(detected) ? detected : "" } : {}),
                    ...(address !== null ? { address } : {}),
                  }));
                }}
              />
              <div className="request-form-field">
                <label htmlFor="area"><T>Service area</T></label>
                <select
                  id="area"
                  name="area"
                  value={formData.customArea === null ? formData.area : "other"}
                  onChange={(event) => {
                    const area = event.target.value;
                    if (area === "other") {
                      setFormData((previous) => ({ ...previous, customArea: "" }));
                      return;
                    }
                    manualArea.current = true;
                    setFormData((previous) => ({ ...previous, area, customArea: null }));
                  }}
                  required
                >
                  <option value="">Select your area</option>
                  {areaOptions.map((area) => (
                    <option value={area} key={area}>{area}</option>
                  ))}
                  <option value="other">Other (enter area name)</option>
                </select>
              </div>
              {formData.customArea !== null && (
                <div className="request-form-grid">
                  <div className="request-form-field">
                    <label htmlFor="customArea"><T>Your area name</T></label>
                    <input
                      id="customArea"
                      name="customArea"
                      type="text"
                      value={formData.customArea}
                      onChange={handleChange}
                      maxLength={100}
                      placeholder="Enter your neighbourhood"
                      required
                    />
                  </div>
                  <div className="request-form-field">
                    <label htmlFor="matchingArea"><T>Nearest service area</T></label>
                    <select
                      id="matchingArea"
                      name="area"
                      value={formData.area}
                      onChange={(event) => {
                        manualArea.current = true;
                        handleChange(event);
                      }}
                      required
                    >
                      <option value="">Select a nearby area</option>
                      {areaOptions.map((area) => (
                        <option key={area} value={area}>{area}</option>
                      ))}
                    </select>
                    <span className="request-field-hint">We use this area to match you with providers.</span>
                  </div>
                </div>
              )}
              <div className="request-form-grid">
                <div className="request-form-field">
                  <label htmlFor="preferredStart"><CalendarDays size={15} />Preferred date &amp; time (Dhaka)</label>
                  <input
                    id="preferredStart"
                    name="preferredStart"
                    type="datetime-local"
                    min={getMinDateTime()}
                    value={formData.preferredStart}
                    onChange={handleChange}
                    required
                  />
                </div>
                <div className="request-form-field">
                  <label htmlFor="estimatedDurationMinutes"><Clock3 size={15} /><T>Estimated duration (optional)</T></label>
                  <select
                    id="estimatedDurationMinutes"
                    name="estimatedDurationMinutes"
                    value={formData.estimatedDurationMinutes}
                    onChange={handleChange}
                  >
                    {formData.estimatedDurationMinutes && !["30","60","90","120","180","240","480"].includes(String(formData.estimatedDurationMinutes)) &&
                      <option value={formData.estimatedDurationMinutes}>{formData.estimatedDurationMinutes} min</option>}
                    <option value="30">30 minutes</option>
                    <option value="60">1 hour</option>
                    <option value="90">1 hour 30 minutes</option>
                    <option value="120">2 hours</option>
                    <option value="180">3 hours</option>
                    <option value="240">4 hours</option>
                    <option value="480">8 hours</option>
                  </select>
                </div>
              </div>
            </section>
 
            <div className="request-form-divider" />
 
            <section className="request-form-section">
              <div className="request-form-section-title">
                <span>03</span>
                <div><h3>Budget &amp; reference images</h3><p>Both are optional. Attach photos to help describe the work.</p></div>
              </div>
              <div className="request-form-field">
                {!isEditing && options.length>0 && <div className="feature-box">
                  <strong><T>Service packages</T></strong>
                  {options.map(option=><button type="button" key={option.tier} aria-pressed={pack===option}
                    onClick={()=>{
                      setTier(pack===option ? "" : option.tier);
                      if(pack!==option) setFormData(prev=>({...prev,budget:String(option.price),
                        estimatedDurationMinutes:String(option.minutes),description:prev.description || option.scope}));
                    }}>{option.tier} · ৳{option.price} · {option.minutes} min — {option.scope}</button>)}
                  <small><T>Changing the package price or duration makes this a custom request.</T></small>
                </div>}
                <PriceRange category={formData.category} area={formData.area} apply={amount=>setFormData(prev=>({...prev,budget:String(amount)}))}/>
                <label htmlFor="budget"><T>Budget in BDT (optional)</T></label>
                <div className="request-budget-input">
                  <span aria-hidden="true">৳</span>
                  <input
                    id="budget"
                    name="budget"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="2,500"
                    value={formData.budget}
                    onChange={handleChange}
                  />
                </div>
              </div>
              <div className="request-form-field">
                <label>Upload reference images (optional, up to 5)</label>
                <input
                  id="referenceImageFiles"
                  ref={imageInputRef}
                  className="reference-image-file-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleReferenceFiles}
                  tabIndex={-1}
                  aria-hidden="true"
                  disabled={
                    formData.referenceImages.filter(Boolean).length +
                      referenceFiles.length >=
                    5
                  }
                />
                <div
                  className={`reference-image-dropzone ${
                    draggingImages ? "is-dragging" : ""
                  }`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDraggingImages(true);
                  }}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget)) {
                      setDraggingImages(false);
                    }
                  }}
                  onDrop={handleImageDrop}
                >
                  <UploadCloud size={24} aria-hidden="true" />
                  <span>
                    <strong>Drop images here</strong> or browse your device
                  </span>
                  <small>JPEG, PNG, or WebP · up to 1 MB each</small>
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    disabled={
                      formData.referenceImages.filter(Boolean).length +
                        referenceFiles.length >=
                      5
                    }
                  >
                    <T>Choose images</T>
                  </button>
                </div>
                <label><T>Or add public image URLs</T></label>
                {formData.referenceImages.map((image, index) => (
                  <div className="reference-image-input" key={`image-${index}`}>
                    {image.startsWith("data:image/") ? (
                      <input
                        type="text"
                        value={`Uploaded image ${index + 1}`}
                        aria-label={`Uploaded reference image ${index + 1}`}
                        readOnly
                      />
                    ) : (
                      <input
                        type="url"
                        value={image}
                        placeholder="https://example.com/image.jpg"
                        aria-label={`Reference image URL ${index + 1}`}
                        onChange={(event) => setReferenceImage(index, event.target.value)}
                      />
                    )}
                    <button
                      type="button"
                      aria-label={`Remove reference image ${index + 1}`}
                      onClick={() =>
                        setFormData((previous) => ({
                          ...previous,
                          referenceImages: previous.referenceImages.filter(
                            (_, imageIndex) => imageIndex !== index
                          ),
                        }))
                      }
                    >
                      <X size={16} />
                    </button>
                    <img src={getImageLink(image)} alt={`Reference preview ${index + 1}`} />
                  </div>
                ))}
                {referenceFiles.map((file, index) => (
                  <div className="reference-image-input" key={`${file.name}-${index}`}>
                    <input
                      type="text"
                      value={file.name}
                      aria-label={`New reference image ${index + 1}`}
                      readOnly
                    />
                    <button
                      type="button"
                      aria-label={`Remove new reference image ${index + 1}`}
                      onClick={() =>
                        setReferenceFiles((previous) =>
                          previous.filter((_, fileIndex) => fileIndex !== index)
                        )
                      }
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
                {imageError && <span className="location-picker-error" role="alert">{imageError}</span>}
                {formData.referenceImages.filter(Boolean).length + referenceFiles.length < 5 && (
                  <button
                    type="button"
                    className="add-reference-image-button"
                    onClick={() =>
                      setFormData((previous) => ({
                        ...previous,
                        referenceImages: [...previous.referenceImages, ""],
                      }))
                    }
                  >
                    <Plus size={15} /> <T>Add image link</T>
                  </button>
                )}
              </div>
            </section>
 
            {!isEditing && !formData.urgent && <div className="feature-box">
              <label><T>Repeat service</T>
                <select value={interval} onChange={e=>setIntervalDays(Number(e.target.value))}>
                  <option value="0"><T>Once</T></option><option value="7"><T>Weekly</T></option><option value="14"><T>Every two weeks</T></option>
                </select>
              </label>
              {repeatDays>0 && <>
                <label><T>Total visits</T><select value={visits} onChange={e=>setVisits(Number(e.target.value))}>
                  {[2,3,4,5,6,7,8].map(n=><option key={n}>{n}</option>)}
                </select></label>
                <p><T>Each visit creates a separate request now. Review and accept a quote for each date. Budget is per visit.</T></p>
                {formData.preferredStart && <ol>{Array.from({length:visits},(_,i)=><li key={i}>
                  {new Date(Date.parse(formData.preferredStart+"+06:00")+i*interval*86400000).toLocaleString("en-GB",{timeZone:"Asia/Dhaka",dateStyle:"medium",timeStyle:"short"})}
                </li>)}</ol>}
              </>}
            </div>}
                {(eligible || instant) && <section className="hl-panel hl-instant">
                  <label className="hl-check"><input type="checkbox" checked={instant} onChange={e=>setInstant(e.target.checked)} /> Book instantly without a quotation</label>
                  {!eligible && <p role="alert">Restore the original package scope, price, duration and single visit or turn instant booking off.</p>}
                  {eligible && instant && <>
                    <strong>{pack.tier} · {pack.minutes} min · {pack.warrantyDays ? pack.warrantyDays+" warranty days" : "No warranty"}</strong>
                    {!!pack.discountCap && catalogue.couponsEnabled !== false && <div className="hl-row">
                      <label>Coupon<input value={coupon} maxLength={24} onChange={e=>setCoupon(e.target.value)}/></label>
                      <button type="button" disabled={!code || checking} onClick={checkCoupon}>Apply coupon</button>
                    </div>}
                    {!!discount && <span>Package ৳{pack.price.toLocaleString("en-BD")} − discount ৳{discount.toLocaleString("en-BD")}</span>}
                    <div className="hl-line"><strong>Total</strong><strong>৳{total.toLocaleString("en-BD")}</strong></div>
                    <small>Only the listed scope is included. Payment is due after completion.</small>
                  </>}
                </section>}
            <div className="request-form-submit-area">
              <div className="request-submit-note">
                <ShieldCheck size={18} />
                <span>{instant && eligible ? "Confirming reserves this time with your professional." : directUnavailable ? "Choose an available professional to send this request." : selectedProvider ? "Your request will only be sent to the selected professional." : "Your request will be shared with approved professionals."}</span>
              </div>
              <div className="request-submit-actions">
                {isEditing && (
                  <button
                    type="button"
                    className="request-cancel-button"
                    disabled={saving}
                    onClick={handleCancelRequest}
                  >
                    <T>Cancel request</T>
                  </button>
                )}
                <button type="submit" className="request-submit-button" disabled={saving || directUnavailable || checking || catalogue.maintenance || (instant && (!eligible || (!!code && !discount)))}>
                  {saving ? "Saving request..." : instant ? "Confirm instant booking" : isEditing ? "Save Changes" : repeatDays ? "Submit "+visits+" requests" : "Submit Request"}
                  {!saving && <Send size={17} />}
                </button>
              </div>
            </div>
          </form>
        </main>
      </div>
    </div>
  );
}
 
export default CreateRequest;

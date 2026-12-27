import { useCatalogue } from "../services/catalogue";
import { T, LanguageSwitch } from "../Language";
import { useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  Check,
  FileCheck2,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import { SERVICE_AREAS } from "../constants/serviceOptions";
import { serviceRequestCategories } from "../services/serviceCatalog";
import "./auth.css";

const providerSteps = [
  { title: "Personal info", description: "Your account details" },
  { title: "Skills & services", description: "What you offer" },
  { title: "Experience & ID", description: "Admin verification" },
];

function AuthField({ label, id, icon: Icon, children }) {
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-input-wrapper">
        <Icon size={17} aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}

function Register() {
  useCatalogue();
  const { register, getAuthErrorMessage } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const formRef = useRef(null);

  const [role, setRole] = useState(
    searchParams.get("role") === "provider" ? "provider" : "customer"
  );
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [serviceCategories, setServiceCategories] = useState([]);
  const [serviceAreas, setServiceAreas] = useState([]);
  const [skills, setSkills] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [verificationDocument, setVerificationDocument] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isProvider = role === "provider";

  const toggleItem = (setItems, item) => {
    setItems((current) =>
      current.includes(item)
        ? current.filter((value) => value !== item)
        : [...current, item]
    );
    setError("");
  };

  const validateStep = () => {
    if (!formRef.current?.reportValidity()) return false;
    if (isProvider && step === 0 && password !== confirmPassword) {
      setError("Passwords do not match.");
      return false;
    }

    if (isProvider && step === 1) {
      if (!serviceCategories.length) {
        setError("Choose at least one service category.");
        return false;
      }
      if (!serviceAreas.length) {
        setError("Choose at least one service area.");
        return false;
      }
      const skillList = skills.split(",").map((skill) => skill.trim()).filter(Boolean);
      if (
        !skillList.length ||
        skillList.length > 20 ||
        skillList.some((skill) => skill.length > 80)
      ) {
        setError("Enter 1 to 20 skills, each 80 characters or fewer.");
        return false;
      }
    }

    return true;
  };

  const goToNextStep = () => {
    setError("");
    if (!validateStep()) return;
    setStep((current) => Math.min(current + 1, providerSteps.length - 1));
  };

  const handleDocumentChange = (event) => {
    const file = event.target.files?.[0] || null;
    if (file && file.size > 5 * 1024 * 1024) {
      setVerificationDocument(null);
      event.target.value = "";
      setError("The verification document must be 5 MB or smaller.");
      return;
    }

    setError("");
    setVerificationDocument(file);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (isProvider && step < providerSteps.length - 1) {
      goToNextStep();
      return;
    }

    if (!validateStep()) return;
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);

    try {
      let registrationData = { name, email, phone, address, password, role };

      if (isProvider) {
        const formData = new FormData();
        formData.append("name", name);
        formData.append("email", email);
        formData.append("phone", phone);
        formData.append("address", address);
        formData.append("password", password);
        formData.append("role", role);
        formData.append(
          "serviceCategories",
          JSON.stringify(serviceCategories)
        );
        formData.append("serviceAreas", JSON.stringify(serviceAreas));
        formData.append(
          "skills",
          JSON.stringify(
            skills.split(",").map((skill) => skill.trim()).filter(Boolean)
          )
        );
        formData.append("experienceYears", experienceYears);
        formData.append("verificationDocument", verificationDocument);
        registrationData = formData;
      }

      const data = await register(registrationData);
      if (data.requiresEmailVerification) {
        navigate(`/verify-email?email=${encodeURIComponent(data.email || email)}`);
        return;
      }
      if (data.user.role === "customer") {
        navigate("/customer/dashboard");
      } else if (data.user.role === "provider") {
        navigate("/provider/dashboard");
      }
    } catch (submitError) {
      setError(getAuthErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  const changeRole = (nextRole) => {
    setRole(nextRole);
    setStep(0);
    setError("");
  };

  return (
    <div className="auth-page">
      <LanguageSwitch />
      <main className="auth-shell register-shell">
        <section className="auth-story">
          <Link to="/" className="auth-brand" aria-label="HelpLagbe home">
            <span className="auth-brand-mark">H</span>
            <span>Help<span>Lagbe</span></span>
          </Link>

          <div className="auth-story-content">
            <span className="auth-story-kicker">LOCAL HELP, WITH MORE CLARITY</span>
            <h1>
              <T>One community.</T>
              <br />
              <span>Better everyday help.</span>
            </h1>
            <p>
              Find a trusted local professional or bring your skills to
              neighborhoods across Dhaka.
            </p>
            <div className="auth-story-points">
              <span><Check size={16} /> Compare real quotations</span>
              <span><Check size={16} /> Keep every booking organized</span>
              <span><ShieldCheck size={16} /> Provider applications reviewed</span>
            </div>
            <div className="auth-story-note">
              <MapPin size={18} />
              <span>Built for the way Dhaka gets things done.</span>
            </div>
          </div>
          <span className="auth-story-orbit auth-story-orbit-one" />
          <span className="auth-story-orbit auth-story-orbit-two" />
        </section>

        <section className="auth-panel">
          <div className="auth-card register-card">
            <div className="auth-heading">
              <span className="auth-eyebrow">CREATE YOUR ACCOUNT</span>
              <h2><T>Get started with HelpLagbe</T></h2>
              <p>Choose how you want to use the marketplace.</p>
            </div>

            <div className="role-selection" role="group" aria-label="Account type">
              <button
                type="button"
                className={`role-option ${role === "customer" ? "selected" : ""}`}
                onClick={() => changeRole("customer")}
                aria-pressed={role === "customer"}
              >
                <UserRound size={20} aria-hidden="true" />
                <span><T>Customer</T></span>
                <small>Hire local professionals</small>
              </button>
              <button
                type="button"
                className={`role-option ${role === "provider" ? "selected" : ""}`}
                onClick={() => changeRole("provider")}
                aria-pressed={role === "provider"}
              >
                <BriefcaseBusiness size={20} aria-hidden="true" />
                <span>Service provider</span>
                <small>Offer your services</small>
              </button>
            </div>

            {isProvider && (
              <div className="auth-wizard">
                <div className="auth-wizard-progress">
                  <span style={{ width: `${((step + 1) / providerSteps.length) * 100}%` }} />
                </div>
                <ol className="auth-stepper" aria-label="Provider onboarding steps">
                  {providerSteps.map((wizardStep, index) => (
                    <li
                      className={`${index === step ? "current" : ""} ${index < step ? "complete" : ""}`}
                      key={wizardStep.title}
                      aria-current={index === step ? "step" : undefined}
                    >
                      <span className="auth-step-number">
                        {index < step ? <Check size={13} /> : index + 1}
                      </span>
                      <span className="auth-step-label">
                        <strong>{wizardStep.title}</strong>
                        <small>{wizardStep.description}</small>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <form
              ref={formRef}
              onSubmit={handleSubmit}
              className="auth-form"
              noValidate={false}
            >
              {(!isProvider || step === 0) && (
                <div className="auth-form-step">
                  <div className="auth-step-heading">
                    <span>STEP 01{isProvider ? " / 03" : ""}</span>
                    <h3>{isProvider ? "Tell us about yourself" : "Your account details"}</h3>
                  </div>

                  <div className="auth-form-grid">
                    <AuthField label="Full name" id="name" icon={UserRound}>
                      <input
                        id="name"
                        type="text"
                        autoComplete="name"
                        placeholder="Your full name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        minLength={2}
                        maxLength={80}
                        required
                      />
                    </AuthField>
                    <AuthField label="Email address" id="register-email" icon={Mail}>
                      <input
                        id="register-email"
                        type="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        maxLength={254}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        required
                      />
                    </AuthField>
                    <AuthField label="Phone number" id="phone" icon={Phone}>
                      <input
                        id="phone"
                        type="tel"
                        autoComplete="tel"
                        placeholder="+880 1XXX-XXXXXX"
                        value={phone}
                        maxLength={30}
                        onChange={(event) => setPhone(event.target.value)}
                        required={isProvider}
                      />
                    </AuthField>
                    {isProvider && (
                      <AuthField label="Neighborhood / address" id="address" icon={MapPin}>
                        <input
                          id="address"
                          type="text"
                          autoComplete="street-address"
                          placeholder="Area or neighborhood"
                          value={address}
                          onChange={(event) => setAddress(event.target.value)}
                        />
                      </AuthField>
                    )}
                    <AuthField label="Password" id="register-password" icon={LockKeyhole}>
                      <input
                        id="register-password"
                        type="password"
                        autoComplete="new-password"
                        placeholder="At least 8 characters"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        minLength={8}
                        maxLength={128}
                        required
                      />
                    </AuthField>
                    <AuthField label="Confirm password" id="confirm-password" icon={LockKeyhole}>
                      <input
                        id="confirm-password"
                        type="password"
                        autoComplete="new-password"
                        placeholder="Enter password again"
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        minLength={8}
                        maxLength={128}
                        required
                      />
                    </AuthField>
                  </div>
                </div>
              )}

              {isProvider && step === 1 && (
                <div className="auth-form-step">
                  <div className="auth-step-heading">
                    <span>STEP 02 / 03</span>
                    <h3><T>What services do you provide?</T></h3>
                    <p>Select the work you do and areas you serve.</p>
                  </div>

                  <fieldset className="auth-choice-group">
                    <legend><T>Service categories</T> <span>Select all that apply</span></legend>
                    <div className="auth-choice-grid">
                      {serviceRequestCategories.map((category) => (
                        <label className="auth-choice" key={category}>
                          <input
                            type="checkbox"
                            checked={serviceCategories.includes(category)}
                            onChange={() =>
                              toggleItem(setServiceCategories, category)
                            }
                          />
                          <span>{category}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <fieldset className="auth-choice-group auth-area-group">
                    <legend><T>Service areas</T> <span>Select all that apply</span></legend>
                    <div className="auth-choice-grid auth-area-grid">
                      {SERVICE_AREAS.map((serviceArea) => (
                        <label className="auth-choice" key={serviceArea}>
                          <input
                            type="checkbox"
                            checked={serviceAreas.includes(serviceArea)}
                            onChange={() =>
                              toggleItem(setServiceAreas, serviceArea)
                            }
                          />
                          <span>{serviceArea}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <div className="auth-field">
                    <label htmlFor="provider-skills"><T>Skills</T></label>
                    <textarea
                      id="provider-skills"
                      className="auth-textarea"
                      placeholder="e.g. Leak repair, pipe fitting, tap installation"
                      value={skills}
                      onChange={(event) => setSkills(event.target.value)}
                      maxLength={1000}
                      rows={3}
                    />
                    <small className="auth-field-hint">Separate each skill with a comma.</small>
                  </div>
                </div>
              )}

              {isProvider && step === 2 && (
                <div className="auth-form-step">
                  <div className="auth-step-heading">
                    <span>STEP 03 / 03</span>
                    <h3><T>Experience & verification</T></h3>
                    <p>Share your experience and upload one document for admin review.</p>
                  </div>

                  <div className="auth-field auth-experience-field">
                    <label htmlFor="experience-years"><T>Years of experience</T></label>
                    <input
                      id="experience-years"
                      className="auth-plain-input"
                      type="number"
                      min="0"
                      max="60"
                      step="1"
                      value={experienceYears}
                      onChange={(event) => setExperienceYears(event.target.value)}
                      required
                    />
                    <small className="auth-field-hint">
                      New to professional work? Enter 0.
                    </small>
                  </div>

                  <div className="auth-field">
                    <label htmlFor="verification-document"><T>Verification document</T></label>
                    <p className="auth-field-hint"><T>Include your national ID and professional certificate together in one PDF for admin review.</T></p>
                    <div className="auth-upload-card">
                      <FileCheck2 size={22} aria-hidden="true" />
                      <div>
                        <strong>{verificationDocument?.name || "Choose a document"}</strong>
                        <small>PDF, JPG, PNG or WEBP · up to 5 MB</small>
                      </div>
                      <input
                        id="verification-document"
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                        onChange={handleDocumentChange}
                        required
                      />
                    </div>
                    <small className="auth-field-hint">
                      Your document is stored privately and is only downloadable by an admin reviewer.
                    </small>
                  </div>

                  <div className="auth-verification-note">
                    <ShieldCheck size={18} aria-hidden="true" />
                    <p>
                      Your account will remain pending until an admin reviews your
                      application. You can update your profile after registration.
                    </p>
                  </div>
                </div>
              )}

              {error && <p className="auth-error" role="alert">{error}</p>}

              <div className="auth-wizard-actions">
                {isProvider && step > 0 ? (
                  <button
                    type="button"
                    className="auth-back-step"
                    onClick={() => {
                      setError("");
                      setStep((current) => Math.max(current - 1, 0));
                    }}
                    disabled={submitting}
                  >
                    <ArrowLeft size={16} aria-hidden="true" />
                    <T>Back</T>
                  </button>
                ) : <span />}

                {isProvider && step < providerSteps.length - 1 ? (
                  <button type="button" className="auth-submit" onClick={goToNextStep}>
                    <T>Continue</T>
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                ) : (
                  <button type="submit" className="auth-submit" disabled={submitting}>
                    {submitting
                      ? "Creating account..."
                      : isProvider
                        ? "Submit for verification"
                        : "Create account"}
                    {!submitting && <ArrowRight size={17} aria-hidden="true" />}
                  </button>
                )}
              </div>
            </form>

            <p className="auth-switch">
              Already have an account? <Link to="/login"><T>Log in</T></Link>
            </p>
            <Link to="/" className="auth-back-home"><T>← Back to home</T></Link>
          </div>
        </section>
      </main>
    </div>
  );
}

export default Register;

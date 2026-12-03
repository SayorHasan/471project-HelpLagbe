
import { useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  MapPin,
  ClipboardList,
  Send,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";

import { createServiceRequest } from "../../services/serviceRequestService";
import {
  customerServices,
  serviceRequestCategories,
} from "../../services/serviceCatalog";

const getMinDateTime = () => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());

  return now.toISOString().slice(0, 16);
};

function CreateRequest() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const selectedService = customerServices.find(
    (service) => service.id === searchParams.get("service")
  );

  const [formData, setFormData] = useState({
    title: selectedService?.name || "",
    category: selectedService?.category || "",
    description: "",
    address: "",
    preferredStart: "",
    estimatedDurationMinutes: "60",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      setLoading(true);
      setError("");

      const requestData = {
        ...formData,
        preferredStart: new Date(formData.preferredStart).toISOString(),
        estimatedDurationMinutes: Number(
          formData.estimatedDurationMinutes
        ),
      };

      await createServiceRequest(requestData);
      navigate("/customer/dashboard");
    } catch (error) {
      setError(
        error.response?.data?.message ||
          "Unable to create your service request. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="create-request-page">
      <div className="create-request-topbar">
        <Link to="/customer/dashboard" className="request-back-link">
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>

        <span className="request-step-label">
          <span className="request-step-dot" />
          NEW SERVICE REQUEST
        </span>
      </div>

      <div className="create-request-layout">
        <aside className="create-request-intro">
          <span className="request-intro-label">LET'S GET IT DONE</span>

          <h1>
            What do you
            <br />
            need <span>help with?</span>
          </h1>

          <p className="request-intro-description">
            Tell us a little about your task. We'll connect you with
            approved professionals who can help.
          </p>

          <div className="request-benefits">
            <div className="request-benefit">
              <div className="request-benefit-icon">
                <ShieldCheck size={19} />
              </div>
              <div>
                <strong>Verified professionals</strong>
                <span>Connect with approved service providers.</span>
              </div>
            </div>

            <div className="request-benefit">
              <div className="request-benefit-icon">
                <ClipboardList size={19} />
              </div>
              <div>
                <strong>Compare quotations</strong>
                <span>Review offers before choosing a professional.</span>
              </div>
            </div>

            <div className="request-benefit">
              <div className="request-benefit-icon">
                <CheckCircle2 size={19} />
              </div>
              <div>
                <strong>You stay in control</strong>
                <span>Choose the offer that works best for you.</span>
              </div>
            </div>
          </div>

          <div className="request-intro-note">
            <span>YOUR NEXT STEP</span>
            <p>
              Submit your request. Professionals can then send you
              quotations.
            </p>
            <ArrowRight size={20} />
          </div>
        </aside>

        <main className="create-request-main">
          <div className="request-form-heading">
            <div>
              <span className="request-form-eyebrow">REQUEST DETAILS</span>
              <h2>Create your request</h2>
              <p>Fill in the details below to get started.</p>
            </div>

            <div className="request-form-heading-icon">
              <ClipboardList size={25} />
            </div>
          </div>

          <form className="create-request-form" onSubmit={handleSubmit}>
            {error && (
              <div className="request-form-error">
                {error}
              </div>
            )}

            <section className="request-form-section">
              <div className="request-form-section-title">
                <span>01</span>
                <div>
                  <h3>Service information</h3>
                  <p>Describe the work you need done.</p>
                </div>
              </div>

              <div className="request-form-field">
                <label htmlFor="title">What service do you need?</label>
                <input
                  id="title"
                  name="title"
                  type="text"
                  placeholder="e.g. Bathroom tap repair"
                  value={formData.title}
                  onChange={handleChange}
                  maxLength={100}
                  required
                />
              </div>

              <div className="request-form-field">
                <label htmlFor="category">Choose a category</label>
                <select
                  id="category"
                  name="category"
                  value={formData.category}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select service category</option>
                  {serviceRequestCategories.map((category) => (
                    <option value={category} key={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>

              <div className="request-form-field">
                <label htmlFor="description">Describe your problem</label>
                <textarea
                  id="description"
                  name="description"
                  placeholder="Explain what needs to be fixed or completed. Include any useful details..."
                  value={formData.description}
                  onChange={handleChange}
                  rows={4}
                  maxLength={2000}
                  required
                />
                <span className="request-field-hint">
                  Include details that will help professionals understand your task.
                </span>
              </div>
            </section>

            <div className="request-form-divider" />

            <section className="request-form-section">
              <div className="request-form-section-title">
                <span>02</span>
                <div>
                  <h3>Location & schedule</h3>
                  <p>Where and when should the service happen?</p>
                </div>
              </div>

              <div className="request-form-field">
                <label htmlFor="address">
                  <MapPin size={15} />
                  Service address
                </label>
                <textarea
                  id="address"
                  name="address"
                  placeholder="Enter the complete address where the service is needed"
                  value={formData.address}
                  onChange={handleChange}
                  rows={2}
                  maxLength={300}
                  required
                />
              </div>

              <div className="request-form-grid">
                <div className="request-form-field">
                  <label htmlFor="preferredStart">
                    <CalendarDays size={15} />
                    Preferred date & time
                  </label>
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
                  <label htmlFor="estimatedDurationMinutes">
                    <Clock3 size={15} />
                    Estimated duration
                  </label>
                  <select
                    id="estimatedDurationMinutes"
                    name="estimatedDurationMinutes"
                    value={formData.estimatedDurationMinutes}
                    onChange={handleChange}
                    required
                  >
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

            <div className="request-form-submit-area">
              <div className="request-submit-note">
                <ShieldCheck size={18} />
                <span>Your request will be shared with approved professionals.</span>
              </div>

              <button
                type="submit"
                className="request-submit-button"
                disabled={loading}
              >
                {loading ? "Submitting request..." : "Submit Request"}
                {!loading && <Send size={17} />}
              </button>
            </div>
          </form>
        </main>
      </div>
    </div>
  );
}

export default CreateRequest;

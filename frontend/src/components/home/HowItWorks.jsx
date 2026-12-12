
import { useState } from "react";
import { ArrowRight, Check, Clock3, MapPin, Star } from "lucide-react";

const steps = [
  {
    number: "01",
    title: "Post a request",
    description:
      "Describe the job, add a map pin, and share when you need the help.",
    icon: MapPin,
    preview: "A request, made clear",
    previewText: "Bathroom tap repair",
    status: "Ready to share",
    detail: "Mirpur · Preferred time selected",
  },
  {
    number: "02",
    title: "Compare live quotes",
    description:
      "Review proposed prices, provider experience, ratings, and availability.",
    icon: Star,
    preview: "A better-informed choice",
    previewText: "Quotations to compare",
    status: "Compare your options",
    detail: "Price · Experience · Reviews",
  },
  {
    number: "03",
    title: "Track the booking",
    description:
      "Hire the right professional and keep booking updates in one place.",
    icon: Clock3,
    preview: "Every update, in one place",
    previewText: "Professional confirmed",
    status: "Booking is on track",
    detail: "Status history stays with your booking",
  },
];

function HowItWorks() {
  const [activeStep, setActiveStep] = useState(0);
  const active = steps[activeStep];

  return (
    <section className="section process-section" id="how-it-works">
      <div className="container">
        <div className="center-heading">
          <span className="section-kicker">FROM FIRST SEARCH TO FINISHED JOB</span>
          <h2>Easy to start. Clear at every step.</h2>
          <p>Stay in control from the first request to the final update.</p>
        </div>

        <div className="workflow-layout">
          <div className="workflow-steps">
            <div className="workflow-rail">
              <span
                className="workflow-rail-progress"
                style={{ transform: `scaleY(${activeStep / (steps.length - 1)})` }}
              />
            </div>
            {steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <button
                  type="button"
                  className={`workflow-step ${activeStep === index ? "is-active" : ""} ${activeStep > index ? "is-complete" : ""}`}
                  key={step.number}
                  aria-pressed={activeStep === index}
                  onClick={() => setActiveStep(index)}
                >
                  <span className="workflow-step-index">
                    {activeStep > index ? <Check size={16} /> : step.number}
                  </span>
                  <span className="workflow-step-copy">
                    <strong>{step.title}</strong>
                    <small>{step.description}</small>
                  </span>
                  <Icon className="workflow-step-icon" size={19} />
                </button>
              );
            })}
          </div>

          <div className="workflow-preview" key={activeStep}>
            <div className="workflow-preview-topbar">
              <span className="workflow-preview-brand"><span>H</span> HelpLagbe</span>
              <span className="workflow-preview-indicator"><i /> {active.status}</span>
            </div>
            <div className="workflow-preview-body">
              <span className="workflow-preview-kicker">YOUR SERVICE JOURNEY</span>
              <h3>{active.preview}</h3>
              <div className="workflow-preview-card">
                <span className="workflow-preview-card-icon">
                  {activeStep === 0 ? <MapPin size={19} /> : activeStep === 1 ? <Star size={19} /> : <Clock3 size={19} />}
                </span>
                <span className="workflow-preview-card-copy">
                  <strong>{active.previewText}</strong>
                  <small>{active.detail}</small>
                </span>
                <ArrowRight size={17} />
              </div>
              <div className="workflow-preview-lines">
                <span /><span /><span />
              </div>
              <div className="workflow-preview-footer">
                <span>Step {activeStep + 1} of {steps.length}</span>
                <div>{steps.map((step, index) => (
                  <i className={index <= activeStep ? "is-active" : ""} key={step.number} />
                ))}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default HowItWorks;

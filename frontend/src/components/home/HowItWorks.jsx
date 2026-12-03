
const steps = [
  {
    number: "01",
    title: "Tell us what you need",
    description:
      "Choose a service, describe your problem, and share your location.",
    icon: "✎",
  },
  {
    number: "02",
    title: "Compare professionals",
    description:
      "Receive quotations and compare prices, experience, and ratings.",
    icon: "⌕",
  },
  {
    number: "03",
    title: "Hire with confidence",
    description:
      "Choose the right professional and manage your service booking.",
    icon: "✓",
  },
];

function HowItWorks() {
  return (
    <section className="section process-section" id="how-it-works">
      <div className="container">
        <div className="center-heading">
          <span className="section-kicker">
            A BETTER WAY TO GET THINGS DONE
          </span>
          <h2>Three simple steps.</h2>
          <p>Finding and hiring the right professional shouldn't be hard.</p>
        </div>

        <div className="steps-grid">
          {steps.map((step) => (
            <article className="step-card" key={step.number}>
              <div className="step-top">
                <span className="step-number">{step.number}</span>
                <span className="step-icon">{step.icon}</span>
              </div>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export default HowItWorks;

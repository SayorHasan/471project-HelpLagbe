import { T } from "../../Language";
const steps = [
  ["Describe your job", "Pick a service, pin your location in Dhaka and choose a time."],
  ["Compare real quotes", "Check prices, ratings and verified profiles before you hire."],
  ["Track & pay safely", "Chat in the app, follow progress live and pay when you’re satisfied."],
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="home-guide">
      <div className="container home-section">
        <h2><T>How it works</T></h2>
        <ol>
          {steps.map(([title, copy], index) => (
            <li key={title}>
              <span aria-hidden="true">{index + 1}</span>
              <div><h3><T>{title}</T></h3><p><T>{copy}</T></p></div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

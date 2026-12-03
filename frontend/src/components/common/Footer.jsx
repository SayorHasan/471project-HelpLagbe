
import { Link } from "react-router-dom";

function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-main">
          <div className="footer-brand">
            <a href="#home" className="brand footer-logo">
              <span className="brand-mark">H</span>
              <span>
                Help<span className="brand-highlight">Lagbe</span>
              </span>
            </a>

            <p>
              Making everyday services easier to find, compare, and hire.
            </p>
          </div>

          <div className="footer-column">
            <h4>Explore</h4>
            <a href="#services">Services</a>
            <a href="#how-it-works">How it works</a>
            <a href="#why-us">Why HelpLagbe</a>
          </div>

          <div className="footer-column">
            <h4>Get started</h4>
            <Link to="/login">Log in</Link>
            <Link to="/register">Create an account</Link>
            <Link to="/register?role=provider">Become a provider</Link>
          </div>

          <div className="footer-column">
            <h4>Help</h4>
            <a href="#contact">Contact us</a>
            <a href="#privacy">Privacy policy</a>
            <a href="#terms">Terms of service</a>
          </div>
        </div>

        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} HelpLagbe. All rights reserved.
          </span>
          <span>Made to make everyday life easier.</span>
        </div>
      </div>
    </footer>
  );
}

export default Footer;

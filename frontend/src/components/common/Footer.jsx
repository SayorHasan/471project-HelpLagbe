
import { Link } from "react-router-dom";

function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-main">
          <div className="footer-brand">
            <Link to="/#home" className="brand footer-logo">
              <span className="brand-mark">H</span>
              <span>
                Help<span className="brand-highlight">Lagbe</span>
              </span>
            </Link>

            <p>
              Making everyday services easier to find, compare, and hire.
            </p>
          </div>

          <div className="footer-column">
            <h4>Explore</h4>
            <Link to="/#services">Services</Link>
            <Link to="/#how-it-works">How it works</Link>
            <Link to="/#why-us">Why HelpLagbe</Link>
          </div>

          <div className="footer-column">
            <h4>Get started</h4>
            <Link to="/login">Log in</Link>
            <Link to="/register">Create an account</Link>
            <Link to="/register?role=provider">Become a provider</Link>
          </div>

          <div className="footer-column">
            <h4>Help</h4>
            <Link to="/login">Sign in for booking support</Link>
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

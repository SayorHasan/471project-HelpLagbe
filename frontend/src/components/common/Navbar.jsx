
import { useState } from "react";
import { Link } from "react-router-dom";

function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMenu = () => {
    setMobileMenuOpen(false);
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <a href="#home" className="brand" onClick={closeMenu}>
          <span className="brand-mark">H</span>
          <span>
            Help<span className="brand-highlight">Lagbe</span>
          </span>
        </a>

        <button
          className="menu-toggle"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Toggle navigation"
          aria-expanded={mobileMenuOpen}
          aria-controls="main-navigation"
        >
          <span></span>
          <span></span>
          <span></span>
        </button>

        <nav
          id="main-navigation"
          className={`nav-links ${mobileMenuOpen ? "nav-open" : ""}`}
        >
          <a href="#services" onClick={closeMenu}>Services</a>
          <a href="#how-it-works" onClick={closeMenu}>How it works</a>
          <a href="#why-us" onClick={closeMenu}>Why HelpLagbe</a>
          <a href="#become-provider" onClick={closeMenu}>
            Become a provider
          </a>

          <div className="nav-actions">
            <Link to="/login" className="nav-login" onClick={closeMenu}>
              Log in
            </Link>

            <Link
              to="/register"
              className="btn btn-primary nav-register"
              onClick={closeMenu}
            >
              Get started <span>↗</span>
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}

export default Navbar;

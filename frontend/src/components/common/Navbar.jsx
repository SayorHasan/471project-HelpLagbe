import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { MapPin, Menu, X } from "lucide-react";
import { useAuth } from "../../context/useAuth";
import UserAvatar from "./UserAvatar";

const FEATURED_AREAS = ["Gulshan", "Banani", "Dhanmondi", "Uttara", "Mirpur"];

function Navbar({ area = "Gulshan", onAreaChange = () => {} }) {
  const { user, loading, isAuthenticated, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMenu = () => setMobileMenuOpen(false);
  const handleHomeClick = (event) => {
    closeMenu();
    if (location.pathname === "/" && !location.hash) {
      event.preventDefault();
      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
    }
  };

  const dashboardPath = {
    customer: "/customer/dashboard",
    provider: "/provider/dashboard",
    admin: "/admin/dashboard",
  }[user?.role] || "/";

  const action = {
    customer: { label: "Post a Request", to: "/customer/requests/new" },
    provider: { label: "Find Requests", to: "/provider/requests" },
    admin: { label: "Dashboard", to: "/admin/dashboard" },
  }[user?.role] || { label: "Post a Request", to: "/register?role=customer" };

  const discoveryLink = user?.role === "provider"
    ? { label: "Find Requests", to: "/provider/requests" }
    : { label: "Find Pros", to: "/professionals" };

  const handleLogout = () => {
    logout();
    closeMenu();
    navigate("/");
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand" onClick={handleHomeClick} aria-label="HelpLagbe home">
          <span className="brand-mark" aria-hidden="true">H</span>
          <span>
            Help<span className="brand-highlight">Lagbe</span>
          </span>
        </Link>

        <div
          id="main-navigation"
          className={`nav-menu ${mobileMenuOpen ? "nav-menu-open" : ""}`}
        >
          <label className="nav-area-select">
            <MapPin size={15} aria-hidden="true" />
            <select
              value={area}
              onChange={(event) => onAreaChange(event.target.value)}
              aria-label="Choose your Dhaka area"
            >
              {FEATURED_AREAS.map((serviceArea) => (
                <option value={serviceArea} key={serviceArea}>
                  {serviceArea}
                </option>
              ))}
            </select>
          </label>

          <nav className="nav-links" aria-label="Main navigation">
            <Link to="/" onClick={handleHomeClick}>Home</Link>
            <Link to="/#services" onClick={closeMenu}>Services</Link>
            <Link to="/#how-it-works" onClick={closeMenu}>How it works</Link>
            <Link to="/#why-us" onClick={closeMenu}>Why HelpLagbe</Link>
          </nav>

          <div className="nav-actions">
            {!loading && (
              <>
                {user?.role !== "provider" && (
                  <Link
                    to={discoveryLink.to}
                    className="nav-action-link"
                    onClick={closeMenu}
                  >
                    {discoveryLink.label}
                  </Link>
                )}
                {user?.role !== "admin" && (
                  <Link
                    to={action.to}
                    className="btn btn-primary nav-register"
                    onClick={closeMenu}
                  >
                    {action.label}
                  </Link>
                )}
                {isAuthenticated ? (
                  <>
                    <Link
                      to={dashboardPath}
                      className="nav-dashboard-link"
                      onClick={closeMenu}
                    >
                      <UserAvatar className="nav-user-avatar" user={user} aria-hidden="true" />
                      <span>Dashboard</span>
                    </Link>
                    <button
                      type="button"
                      className="nav-login nav-logout"
                      onClick={handleLogout}
                    >
                      Log out
                    </button>
                  </>
                ) : (
                  <Link to="/login" className="nav-login" onClick={closeMenu}>
                    Log in
                  </Link>
                )}
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          className={`menu-toggle ${mobileMenuOpen ? "menu-toggle-open" : ""}`}
          onClick={() => setMobileMenuOpen((isOpen) => !isOpen)}
          aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={mobileMenuOpen}
          aria-controls="main-navigation"
        >
          {mobileMenuOpen
            ? <X size={20} aria-hidden="true" />
            : <Menu size={20} aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}

export default Navbar;

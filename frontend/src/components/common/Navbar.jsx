
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { UserRound } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

function Navbar() {
  const { user, loading, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMenu = () => {
    setMobileMenuOpen(false);
  };

  const handleLogout = () => {
    logout();
    closeMenu();
    navigate("/");
  };

  const dashboardPath = {
    customer: "/customer/dashboard",
    provider: "/provider/dashboard",
    admin: "/admin/dashboard",
  }[user?.role] || "/";

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand" onClick={closeMenu}>
          <span className="brand-mark">H</span>
          <span>
            Help<span className="brand-highlight">Lagbe</span>
          </span>
        </Link>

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
          <Link to="/" onClick={closeMenu}>Home</Link>
          <a href="#services" onClick={closeMenu}>Services</a>
          <a href="#how-it-works" onClick={closeMenu}>How it works</a>
          <a href="#why-us" onClick={closeMenu}>Why HelpLagbe</a>
          <a href="#become-provider" onClick={closeMenu}>
            Become a provider
          </a>

          <div className="nav-actions">
            {!loading && isAuthenticated ? (
              <>
                <button
                  type="button"
                  className="nav-login nav-logout"
                  onClick={handleLogout}
                >
                  Log out
                </button>
                <Link
                  to={dashboardPath}
                  className="nav-profile"
                  aria-label="Open your dashboard"
                  title="Open your dashboard"
                  onClick={closeMenu}
                >
                  <UserRound size={20} aria-hidden="true" />
                </Link>
              </>
            ) : !loading ? (
              <>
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
              </>
            ) : null}
          </div>
        </nav>
      </div>
    </header>
  );
}

export default Navbar;

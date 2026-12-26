import { Link } from "react-router-dom";
import { SERVICE_AREAS } from "../../constants/serviceOptions";
import { customerServices } from "../../services/serviceCatalog";
import { useAuth } from "../../context/useAuth";

export default function Footer({ area }) {
  const { user } = useAuth();
  const workspace = user ? `/${user.role}` : "";
  return (
    <footer className="home-footer">
      <div className="container">
        <div className="home-footer-links">
          <div>
            <h3>Popular services</h3>
            {customerServices.map(({ category }) => (
              <Link key={category} to={`/professionals?${new URLSearchParams({ category, area })}`}>{category}</Link>
            ))}
          </div>
          <div>
            <h3>Dhaka service areas</h3>
            <div className="footer-areas">
              {SERVICE_AREAS.map((name) => (
                <Link key={name} to={`/professionals?area=${encodeURIComponent(name)}`}>{name}</Link>
              ))}
            </div>
          </div>
          <div>
            <h3>Account links</h3>
            {user ? (
              <>
                <Link to={`${workspace}/dashboard`}>My dashboard</Link>
                {user.role !== "admin" && <>
                  <Link to={`${workspace}/profile`}>My profile</Link>
                  <Link to={`${workspace}/bookings`}>My bookings</Link>
                </>}
              </>
            ) : (
              <>
                <Link to="/login">Log in</Link>
                <Link to="/register?role=customer">Create an account</Link>
                <Link to="/register?role=provider">Become a provider</Link>
              </>
            )}
          </div>
          <div>
            <h3>Help & support</h3>
            <Link to="/#how-it-works">How it works</Link>
            <Link to="/#why-us">Trust & safety</Link>
            <Link to={user ? `${workspace}/complaints` : "/login"}>{user ? "Complaints" : "Sign in for booking support"}</Link>
            <Link to="/forgot-password">Reset password</Link>
          </div>
        </div>
        <div className="home-copyright">
          <Link to="/#home" className="brand">HelpLagbe</Link>
          <span>© {new Date().getFullYear()} HelpLagbe. All rights reserved.</span>
        </div>
      </div>
    </footer>
  );
}

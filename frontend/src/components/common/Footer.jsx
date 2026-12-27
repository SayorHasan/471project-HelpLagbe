import { useCatalogue } from "../../services/catalogue";
import { T } from "../../Language";
import { Link } from "react-router-dom";
import { SERVICE_AREAS } from "../../constants/serviceOptions";
import { customerServices } from "../../services/serviceCatalog";
import { useAuth } from "../../context/useAuth";

export default function Footer({ area }) {
  useCatalogue();
  const { user } = useAuth();
  const workspace = user ? `/${user.role}` : "";
  return (
    <footer className="home-footer">
      <div className="container">
        <div className="home-footer-links">
          <div>
            <h3><T>Popular services</T></h3>
            {customerServices.map(({ category }) => (
              <Link key={category} to={`/professionals?${new URLSearchParams({ category, area })}`}>{category}</Link>
            ))}
          </div>
          <div>
            <h3><T>Dhaka service areas</T></h3>
            <div className="footer-areas">
              {SERVICE_AREAS.map((name) => (
                <Link key={name} to={`/professionals?area=${encodeURIComponent(name)}`}>{name}</Link>
              ))}
            </div>
          </div>
          <div>
            <h3><T>Account links</T></h3>
            {user ? (
              <>
                <Link to={`${workspace}/dashboard`}><T>My dashboard</T></Link>
                {user.role !== "admin" && <>
                  <Link to={`${workspace}/profile`}><T>My profile</T></Link>
                  <Link to={`${workspace}/bookings`}><T>My bookings</T></Link>
                </>}
              </>
            ) : (
              <>
                <Link to="/login"><T>Log in</T></Link>
                <Link to="/register?role=customer"><T>Create an account</T></Link>
                <Link to="/register?role=provider"><T>Become a provider</T></Link>
              </>
            )}
          </div>
          <div>
            <h3><T>Help & support</T></h3>
            <Link to="/#how-it-works"><T>How it works</T></Link>
            <Link to="/#why-us"><T>Trust & safety</T></Link>
            <Link to={user ? `${workspace}/complaints` : "/login"}>{user ? "Complaints" : "Sign in for booking support"}</Link>
            <Link to="/forgot-password"><T>Reset password</T></Link>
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

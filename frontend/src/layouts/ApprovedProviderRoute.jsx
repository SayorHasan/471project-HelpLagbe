import { T } from "../Language";
import { Link, Outlet } from "react-router-dom";
import { useAuth } from "../context/useAuth";

// The backend only serves these pages to approved providers. Until then show
// a clear status instead of firing requests that would all fail with 403.
function ApprovedProviderRoute() {
  const { user } = useAuth();

  if (user.providerVerification === "approved") {
    return <Outlet />;
  }

  const rejected = user.providerVerification === "rejected";

  return (
    <section
      role="status"
      style={{ maxWidth: 560, margin: "48px auto", padding: "0 20px", textAlign: "center" }}
    >
      <h2>
        {rejected
          ? "Your provider application was not approved"
          : "Your account is awaiting verification"}
      </h2>
      <p>
        {rejected
          ? "Check your notifications for the reason, then update your profile."
          : "An admin needs to review your provider account before you can find requests, send quotations or take bookings. We will notify you when it is approved."}
      </p>
      <Link to="/provider/profile"><T>Go to my profile</T></Link>
    </section>
  );
}

export default ApprovedProviderRoute;

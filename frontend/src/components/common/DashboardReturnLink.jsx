import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import "./dashboard-return-link.css";

const DASHBOARD_PATHS = {
  customer: "/customer/dashboard",
  provider: "/provider/dashboard",
  admin: "/admin/dashboard",
};

export default function DashboardReturnLink() {
  const { user } = useAuth();
  const dashboardPath = DASHBOARD_PATHS[user?.role];

  if (!dashboardPath) return null;

  return (
    <Link className="dashboard-return-link" to={dashboardPath}>
      <ArrowLeft size={16} aria-hidden="true" />
      <span>Back to dashboard</span>
    </Link>
  );
}

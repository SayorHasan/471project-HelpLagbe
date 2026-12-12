
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  ClipboardList,
  CalendarDays,
  MessageCircle,
  UserRound,
  Settings,
  LogOut,
  BriefcaseBusiness,
  Users,
  ShieldCheck,
  Search,
  History,
  MessageSquareWarning,
  HandCoins,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import "./dashboard.css";

const navigation = {
  customer: [
    { label: "Overview", path: "/customer/dashboard", icon: LayoutDashboard },
    { label: "My Requests", path: "/customer/requests", icon: ClipboardList },
    { label: "My Bookings", path: "/customer/bookings", icon: BriefcaseBusiness },
    { label: "Service History", path: "/customer/history", icon: History },
    { label: "Complaints", path: "/customer/complaints", icon: MessageSquareWarning },
    { label: "Find Professionals", path: "/professionals", icon: Search },
    { label: "Messages", path: "/customer/messages", icon: MessageCircle },
    { label: "My Profile", path: "/customer/profile", icon: UserRound },
  ],


provider: [
  { label: "Overview", path: "/provider/dashboard", icon: LayoutDashboard },
  { label: "Find Requests", path: "/provider/requests", icon: ClipboardList },
  { label: "My Quotations", path: "/provider/quotations", icon: HandCoins },
  { label: "My Bookings", path: "/provider/bookings", icon: BriefcaseBusiness },
  { label: "Service History", path: "/provider/history", icon: History },
  { label: "Complaints", path: "/provider/complaints", icon: MessageSquareWarning },
  { label: "My Schedule", path: "/provider/schedule", icon: CalendarDays },
  { label: "Messages", path: "/provider/messages", icon: MessageCircle },
  { label: "My Profile", path: "/provider/profile", icon: UserRound },
],


  admin: [
    { label: "Overview", path: "/admin/dashboard", icon: LayoutDashboard },
    { label: "Users", path: "/admin/users", icon: Users },
    { label: "Provider Verification", path: "/admin/providers", icon: ShieldCheck },
    { label: "Complaints", path: "/admin/complaints", icon: MessageSquareWarning },
    { label: "Categories", path: "/admin/categories", icon: BriefcaseBusiness },
    { label: "Settings", path: "/admin/settings", icon: Settings },
  ],
};

function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const menuItems = navigation[user.role] || [];

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="dashboard-layout">
      <aside className="dashboard-sidebar">
        <NavLink to="/" className="dashboard-brand">
          Help<span>Lagbe</span>
        </NavLink>

        <div className="sidebar-user">
          {user.role === "customer" ? (
            <button
              type="button"
              className="sidebar-avatar profile-avatar-trigger"
              onClick={() => navigate("/customer/profile")}
              aria-label="Open customer profile"
              title="Open customer profile"
            >
              {user.name?.charAt(0).toUpperCase()}
            </button>
          ) : (
            <div className="sidebar-avatar">
              {user.name?.charAt(0).toUpperCase()}
            </div>
          )}

          <div>
            <h4>{user.name}</h4>
            <p>{user.role}</p>
          </div>
        </div>

        <p className="sidebar-section-title">WORKSPACE</p>

        <nav className="sidebar-navigation" aria-label="Workspace navigation">
          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                title={item.label}
                className={({ isActive }) =>
                  `sidebar-link ${isActive ? "active" : ""}`
                }
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <button className="sidebar-link logout-button" onClick={handleLogout}>
            <LogOut size={19} />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <p>HelpLagbe Workspace</p>
            <h2>Welcome back, {user.name}</h2>
          </div>

          {user.role === "customer" ? (
            <button
              type="button"
              className="header-avatar profile-avatar-trigger"
              onClick={() => navigate("/customer/profile")}
              aria-label="Open customer profile"
              title="Open customer profile"
            >
              {user.name?.charAt(0).toUpperCase()}
            </button>
          ) : (
            <div className="header-avatar">
              {user.name?.charAt(0).toUpperCase()}
            </div>
          )}
        </header>

        <section className="dashboard-content">
          <Outlet />
        </section>
      </main>
    </div>
  );
}

export default DashboardLayout;

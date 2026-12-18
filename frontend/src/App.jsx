import { useEffect } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
 
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import VerifyEmail from "./pages/VerifyEmail";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
 
import ProtectedRoute from "./layouts/ProtectedRoute";
 
import CustomerDashboard from "./pages/customer/Dashboard";
import ProviderDashboard from "./pages/provider/Dashboard";
import AdminDashboard from "./pages/admin/Dashboard";
import DashboardLayout from "./layouts/DashboardLayout";
import Providers from "./pages/admin/Providers";
import Schedule from "./pages/provider/Schedule";
import CreateRequest from "./pages/customer/CreateRequest";
import RequestQuotations from "./pages/customer/RequestQuotations";
import MyBookings from "./pages/customer/MyBookings";
import ProviderBookings from "./pages/provider/Bookings";
import FindRequests from "./pages/provider/FindRequests";
import ProviderQuotations from "./pages/provider/Quotations";
import MyRequests from "./pages/customer/MyRequests";
import CustomerProfile from "./pages/customer/Profile";
import ProviderProfile from "./pages/provider/Profile";
import BookingDetails from "./pages/booking/BookingDetails";
import BookingPayment from "./pages/booking/BookingPayment";
import FindProfessionals from "./pages/customer/FindProfessionals";
import ProfessionalProfile from "./pages/ProfessionalProfile";
import Workspace from "./pages/booking/Workspace";
import ServiceHistory from "./pages/history/ServiceHistory";
import MyComplaints from "./pages/complaints/MyComplaints";
import AdminComplaints from "./pages/admin/Complaints";
import AdminQueues from "./pages/admin/Queues";
import ReviewInsights from "./pages/provider/ReviewInsights";
import MessageCenter from "./pages/messages/MessageCenter";
import EarlyStartPrompt from "./components/common/EarlyStartPrompt";
import PaymentDuePrompt from "./components/common/PaymentDuePrompt";
import LiveBidPopup from "./components/common/LiveBidPopup";
 
 
function NotFound() {
  return <h1>404 — Page Not Found</h1>;
}
 
function RouteScrollManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        const prefersReducedMotion = window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches;
        target.scrollIntoView({
          behavior: prefersReducedMotion ? "auto" : "smooth",
          block: "start",
        });
        return;
      }
    }

    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname, hash]);

  return null;
}

function App() {
  return (
    <BrowserRouter>
      <RouteScrollManager />
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/professionals" element={<FindProfessionals />} />
        <Route path="/professionals/:id" element={<ProfessionalProfile />} />
        <Route element={<ProtectedRoute allowedRoles={["customer", "provider"]} />}>
          <Route path="/workspace/:bookingId" element={<Workspace />} />
        </Route>
 
        {/* Customer routes */}
        <Route element={<ProtectedRoute allowedRoles={["customer"]} />}>
          <Route element={<DashboardLayout />}>
            <Route
              path="/customer/dashboard"
              element={<CustomerDashboard />}
            />
            <Route
              path="/customer/requests/new"
              element={<CreateRequest />}
            />
            <Route
              path="/customer/requests/:requestId/edit"
              element={<CreateRequest />}
            />
            <Route
                path="/customer/requests/:requestId/quotations"
                element={<RequestQuotations />}
              />
              <Route
                path="/customer/bookings"
                element={<MyBookings />}
              />
              <Route
                path="/customer/bookings/:bookingId"
                element={<BookingDetails />}
              />
              <Route
                path="/customer/bookings/:bookingId/payment"
                element={<BookingPayment />}
              />
              <Route
                path="/customer/profile"
                element={<CustomerProfile />}
              />
              <Route
                path="/customer/requests"
                element={<MyRequests />}
              />
              <Route
                path="/customer/history"
                element={<ServiceHistory />}
              />
              <Route
                path="/customer/complaints"
                element={<MyComplaints />}
              />
              <Route
                path="/customer/messages"
                element={<MessageCenter />}
              />
                        </Route>
        </Route>
 
                {/* Provider routes */}
        <Route element={<ProtectedRoute allowedRoles={["provider"]} />}>
          <Route element={<DashboardLayout />}>
            <Route
              path="/provider/dashboard"
              element={<ProviderDashboard />}
            />
 
            <Route
              path="/provider/schedule"
              element={<Schedule />}
            />
            <Route
              path="/provider/bookings"
              element={<ProviderBookings />}
            />
            <Route
              path="/provider/bookings/:bookingId"
              element={<BookingDetails />}
            />
            <Route
              path="/provider/bookings/:bookingId/payment"
              element={<BookingPayment />}
            />
            <Route
              path="/provider/requests"
              element={<FindRequests />}
            />
            <Route
              path="/provider/quotations"
              element={<ProviderQuotations />}
            />
            <Route
              path="/provider/profile"
              element={<ProviderProfile />}
            />
            <Route
              path="/provider/history"
              element={<ServiceHistory />}
            />
            <Route
              path="/provider/complaints"
              element={<MyComplaints />}
            />
            <Route
              path="/provider/reviews"
              element={<ReviewInsights />}
            />
            <Route
              path="/provider/messages"
              element={<MessageCenter />}
            />
          </Route>
        </Route>
 
        {/* Admin routes */}
        <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
          <Route element={<DashboardLayout />}>
            <Route
              path="/admin/dashboard"
              element={<AdminDashboard />}
            />
            <Route path="/admin/providers" element={<Providers />} />
            <Route path="/admin/users" element={<AdminQueues />} />
            <Route path="/admin/bookings" element={<AdminQueues />} />
            <Route path="/admin/complaints" element={<AdminComplaints />} />
          </Route>
        </Route>
 
        <Route path="*" element={<NotFound />} />
      </Routes>
      <EarlyStartPrompt />
      <PaymentDuePrompt />
      <LiveBidPopup />
    </BrowserRouter>
  );
}
 
export default App;
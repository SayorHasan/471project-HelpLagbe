import { T } from "./Language";
import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import ProtectedRoute from "./layouts/ProtectedRoute";
const DashboardLayout = lazy(() => import("./layouts/DashboardLayout"));
import ApprovedProviderRoute from "./layouts/ApprovedProviderRoute";
import EarlyStartPrompt from "./components/common/EarlyStartPrompt";
import PaymentDuePrompt from "./components/common/PaymentDuePrompt";
import LiveBidPopup from "./components/common/LiveBidPopup";

const Home = lazy(() => import("./pages/Home"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const CustomerDashboard = lazy(() => import("./pages/customer/Dashboard"));
const ProviderDashboard = lazy(() => import("./pages/provider/Dashboard"));
const LiveOperations = lazy(() => import("./pages/admin/LiveOperations"));
const AdminDesk = lazy(() => import("./pages/admin/Desk"));
const AdminDashboard = lazy(() => import("./pages/admin/Dashboard"));
const Providers = lazy(() => import("./pages/admin/Providers"));
const Schedule = lazy(() => import("./pages/provider/Schedule"));
const CreateRequest = lazy(() => import("./pages/customer/CreateRequest"));
const RequestQuotations = lazy(() => import("./pages/customer/RequestQuotations"));
const MyBookings = lazy(() => import("./pages/customer/MyBookings"));
const Finance = lazy(() => import("./pages/admin/Finance"));
const Earnings = lazy(() => import("./pages/provider/Earnings"));
const ProviderBookings = lazy(() => import("./pages/provider/Bookings"));
const FindRequests = lazy(() => import("./pages/provider/FindRequests"));
const ProviderQuotations = lazy(() => import("./pages/provider/Quotations"));
const MyRequests = lazy(() => import("./pages/customer/MyRequests"));
const CustomerProfile = lazy(() => import("./pages/customer/Profile"));
const ProviderProfile = lazy(() => import("./pages/provider/Profile"));
const BookingDetails = lazy(() => import("./pages/booking/BookingDetails"));
const BookingPayment = lazy(() => import("./pages/booking/BookingPayment"));
const FindProfessionals = lazy(() => import("./pages/customer/FindProfessionals"));
const ProfessionalProfile = lazy(() => import("./pages/ProfessionalProfile"));
const Workspace = lazy(() => import("./pages/booking/Workspace"));
const BusinessPage = lazy(() => import("./pages/BusinessPage"));
const ServiceHistory = lazy(() => import("./pages/history/ServiceHistory"));
const MyComplaints = lazy(() => import("./pages/complaints/MyComplaints"));
const AdminComplaints = lazy(() => import("./pages/admin/Complaints"));
const AdminQueues = lazy(() => import("./pages/admin/Queues"));
const AdminAuditLogs = lazy(() => import("./pages/admin/AuditLogs"));
const ReviewInsights = lazy(() => import("./pages/provider/ReviewInsights"));
const MessageCenter = lazy(() => import("./pages/messages/MessageCenter"));

function NotFound() {
  return <h1><T>404 — Page Not Found</T></h1>;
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
      <Suspense fallback={<div className="route-loading" role="status">Loading page…</div>}>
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
              path="/customer/household" element={<BusinessPage />} />
              <Route path="/customer/dashboard"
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
              path="/provider/business" element={<BusinessPage />} />
              <Route path="/provider/dashboard"
              element={<ProviderDashboard />}
            />
 
            <Route
              path="/provider/schedule"
              element={<Schedule />}
            />
            <Route element={<ApprovedProviderRoute />}>
              <Route
                path="/provider/earnings" element={<Earnings />} />
              <Route
                path="/provider/bookings"
                element={<ProviderBookings />}
              />
            </Route>
            <Route
              path="/provider/bookings/:bookingId"
              element={<BookingDetails />}
            />
            <Route
              path="/provider/bookings/:bookingId/payment"
              element={<BookingPayment />}
            />
            <Route element={<ApprovedProviderRoute />}>
              <Route
                path="/provider/requests"
                element={<FindRequests />}
              />
            </Route>
            <Route element={<ApprovedProviderRoute />}>
              <Route
                path="/provider/quotations"
                element={<ProviderQuotations />}
              />
            </Route>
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
              path="/admin/executive" element={<BusinessPage />} />
              <Route path="/admin/dashboard"
              element={<AdminDashboard />}
            />
            <Route path="/admin/live" element={<LiveOperations />} />
            {["search","attention","unmatched","reports","people/:id","jobs/:id"].map(page =>
              <Route key={page} path={"/admin/"+page} element={<AdminDesk />} />)}
            <Route path="/admin/providers" element={<Providers />} />
            <Route path="/admin/users" element={<AdminQueues />} />
            <Route path="/admin/bookings" element={<AdminQueues />} />
            <Route path="/admin/disputes" element={<AdminComplaints key="disputes"/>} />
            <Route path="/admin/complaints" element={<AdminComplaints />} />
            <Route path="/admin/finance" element={<Finance />} />
            <Route path="/admin/audit-logs" element={<AdminAuditLogs />} />
          </Route>
        </Route>
 
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
      <EarlyStartPrompt />
      <PaymentDuePrompt />
      <LiveBidPopup />
    </BrowserRouter>
  );
}
 
export default App;
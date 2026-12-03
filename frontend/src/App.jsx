import { BrowserRouter, Routes, Route } from "react-router-dom";

import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";

import ProtectedRoute from "./layouts/ProtectedRoute";

import CustomerDashboard from "./pages/customer/Dashboard";
import ProviderDashboard from "./pages/provider/Dashboard";
import AdminDashboard from "./pages/admin/Dashboard";
import DashboardLayout from "./layouts/DashboardLayout";
import Providers from "./pages/admin/Providers";

function NotFound() {
  return <h1>404 — Page Not Found</h1>;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Customer routes */}
        <Route element={<ProtectedRoute allowedRoles={["customer"]} />}>
          <Route element={<DashboardLayout />}>
            <Route
              path="/customer/dashboard"
              element={<CustomerDashboard />}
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
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

import api from "./api";

export const getAdminDashboardSummary = async () => {
  const response = await api.get("/admin/dashboard-summary");
  return response.data;
};

export const getPendingProviders = async (params = {}) => {
  const response = await api.get("/admin/providers/pending", { params });
  return response.data;
};

export const getAdminUsers = async (params = {}) =>
  (await api.get("/admin/users", { params })).data;

export const getAdminBookings = async (params = {}) =>
  (await api.get("/admin/bookings", { params })).data;

export const getAdminAuditLogs = async (params = {}) =>
  (await api.get("/admin/audit-logs", { params })).data;

export const downloadProviderVerificationDocument = async (providerId) => {
  const response = await api.get(
    `/admin/providers/${providerId}/verification-document`,
    { responseType: "blob" }
  );

  return response.data;
};

export const updateProviderStatus = async (providerId, status, details = {}) => {
  const response = await api.patch(
    `/admin/providers/${providerId}/verification`,
    { status, ...details }
  );

  return response.data;
};

export const setProviderSuspension = async (providerId, data) =>
  (await api.patch(`/admin/providers/${providerId}/suspension`, data)).data;

export const setUserSuspension = async (userId, data) =>
  (await api.patch(`/admin/users/${userId}/suspension`, data)).data;

export const changeAdminUserRole = async (userId, data) =>
  (await api.patch(`/admin/users/${userId}/role`, data)).data;

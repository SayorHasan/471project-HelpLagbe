
import api from "./api";

export const getAdminDashboardSummary = async () => {
  const response = await api.get("/admin/dashboard-summary");
  return response.data;
};

export const getPendingProviders = async () => {
  const response = await api.get("/admin/providers/pending");
  return response.data;
};

export const downloadProviderVerificationDocument = async (providerId) => {
  const response = await api.get(
    `/admin/providers/${providerId}/verification-document`,
    { responseType: "blob" }
  );

  return response.data;
};

export const updateProviderStatus = async (providerId, status) => {
  const response = await api.patch(
    `/admin/providers/${providerId}/verification`,
    { status }
  );

  return response.data;
};

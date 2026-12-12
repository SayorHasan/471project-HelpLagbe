
import api from "./api";

export const getAdminDashboardSummary = async (token) => {
  const response = await api.get("/admin/dashboard-summary", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  return response.data;
};

export const getPendingProviders = async (token) => {
  const response = await api.get("/admin/providers/pending", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  return response.data;
};

export const downloadProviderVerificationDocument = async (
  providerId,
  token
) => {
  const response = await api.get(
    `/admin/providers/${providerId}/verification-document`,
    {
      headers: { Authorization: `Bearer ${token}` },
      responseType: "blob",
    }
  );

  return response.data;
};

export const updateProviderStatus = async (providerId, status, token) => {
  const response = await api.patch(
    `/admin/providers/${providerId}/verification`,
    { status },
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  return response.data;
};

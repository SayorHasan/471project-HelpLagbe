
import api from "./api";

export const getPendingProviders = async (token) => {
  const response = await api.get("/admin/providers/pending", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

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

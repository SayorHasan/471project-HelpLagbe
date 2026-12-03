
import api from "./api";

export const getMyAvailability = async (token) => {
  const response = await api.get("/availability/me", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  return response.data;
};

export const updateMyAvailability = async (availabilityData, token) => {
  const response = await api.put("/availability/me", availabilityData, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  return response.data;
};


import api from "./api";

export const getMyAvailability = async () => {
  const response = await api.get("/availability/me");
  return response.data;
};

export const updateMyAvailability = async (availabilityData) => {
  const response = await api.put("/availability/me", availabilityData);
  return response.data;
};

export const getAvailabilityStatus = async () => {
  const response = await api.get("/availability/status");
  return response.data;
};

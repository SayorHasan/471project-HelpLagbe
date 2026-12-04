import api from "./api";

export const getCustomerProfile = async () => {
  const response = await api.get("/users/profile");
  return response.data;
};

export const updateCustomerProfile = async (profileData) => {
  const response = await api.put("/users/profile", profileData);
  return response.data;
};

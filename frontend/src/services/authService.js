import api from "./api";

export const registerUser = async (userData) => {
  const config =
    typeof FormData !== "undefined" && userData instanceof FormData
      ? { headers: { "Content-Type": "multipart/form-data" } }
      : undefined;
  const response = await api.post("/auth/register", userData, config);
  return response.data;
};

export const loginUser = async (credentials) => {
  const response = await api.post("/auth/login", credentials);
  return response.data;
};

export const getCurrentUser = async (token) => {
  const response = await api.get("/auth/me", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  return response.data;
};
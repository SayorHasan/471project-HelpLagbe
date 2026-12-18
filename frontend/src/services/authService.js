import api from "./api";

let csrfRequest;

export const getCsrfToken = () => {
  if (!csrfRequest) {
    csrfRequest = api
      .get("/auth/csrf")
      .then((response) => response.data)
      .catch((error) => {
        csrfRequest = null;
        throw error;
      });
  }
  return csrfRequest;
};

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

export const logoutUser = async () => {
  const response = await api.post("/auth/logout");
  return response.data;
};

export const forgotPassword = async (email) => {
  const response = await api.post("/auth/forgot-password", { email });
  return response.data;
};

export const resetPassword = async (token, password) => {
  const response = await api.post("/auth/reset-password", { token, password });
  return response.data;
};

export const verifyEmail = async (token) => {
  const response = await api.post("/auth/verify-email", { token });
  return response.data;
};

export const resendVerification = async (email) => {
  const response = await api.post("/auth/resend-verification", { email });
  return response.data;
};

export const getCurrentUser = async () => {
  const response = await api.get("/auth/me");
  return response.data;
};
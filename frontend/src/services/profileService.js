import api from "./api";

export const getCustomerProfile = async () => {
  const response = await api.get("/users/profile");
  return response.data;
};

export const updateCustomerProfile = async (profileData) => {
  const response = await api.put("/users/profile", profileData);
  return response.data;
};

export const SERVER_URL = "http://localhost:3000";

export const getImageLink = (imageUrl) => {
  if (!imageUrl) return "";
  if (
    imageUrl.startsWith("http://") ||
    imageUrl.startsWith("https://") ||
    imageUrl.startsWith("data:")
  ) {
    return imageUrl;
  }
  return `${SERVER_URL}${imageUrl}`;
};

const formDataHeaders = {
  headers: { "Content-Type": "multipart/form-data" },
};

export const getMyProfile = async () => {
  const response = await api.get("/profile/me");
  return response.data;
};

export const updateMyProfile = async (profileData) => {
  const response = await api.put("/profile/me", profileData);
  return response.data;
};

export const uploadProfilePhoto = async (imageFile) => {
  const formData = new FormData();
  formData.append("image", imageFile);
  const response = await api.post("/profile/me/photo", formData, formDataHeaders);
  return response.data;
};

export const addPortfolioImage = async (imageFile, caption) => {
  const formData = new FormData();
  formData.append("image", imageFile);
  formData.append("caption", caption);
  const response = await api.post("/profile/me/portfolio", formData, formDataHeaders);
  return response.data;
};

export const deletePortfolioImage = async (imageId) => {
  const response = await api.delete(`/profile/me/portfolio/${imageId}`);
  return response.data;
};

export const getProviderPublicProfile = async (providerId) => {
  const response = await api.get(`/profile/providers/${providerId}`);
  return response.data;
};
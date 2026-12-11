import api from "./api";

export const getMyHistory = async () => {
  const response = await api.get("/history/me");
  return response.data;
};
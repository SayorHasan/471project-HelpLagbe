import api from "./api";

export const getMySentimentSummary = async () => {
  const response = await api.get("/sentiment/provider/me");
  return response.data;
};
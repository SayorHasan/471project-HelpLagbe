import api from "./api";

export const getMarketplaceRequests = async () => {
  const response = await api.get("/marketplace/requests");
  return response.data;
};

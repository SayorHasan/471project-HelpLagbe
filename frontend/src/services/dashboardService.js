import api from "./api";

export const getSidebarCounts = async () => {
  const response = await api.get("/dashboard/sidebar-counts");
  return response.data;
};

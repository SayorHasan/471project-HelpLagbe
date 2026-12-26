import api from "./api";

export const getMyHistory = async () => {
  const response = await api.get("/history/me");
  return response.data;
};

export const getComplaintBookings = async () => {
  const { data } = await api.get("/history/me", { params: { view: "complaint" } });
  if (data.bookings) return data.bookings;
  // Older servers return grouped history even when the compact view is requested.
  const { ongoing, completed, cancelled } = data.history;
  const activity = (item) => Date.parse(item.updatedAt || item.createdAt || item.startTime);
  return [...ongoing, ...completed, ...cancelled].sort((a, b) => activity(b) - activity(a));
};

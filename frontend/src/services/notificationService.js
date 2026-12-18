import api from "./api";

export const getProviderNotifications = async () => {
  const response = await api.get("/notifications");
  return response.data;
};

export const markProviderNotificationRead = async (notificationId) => {
  const response = await api.patch(`/notifications/${notificationId}/read`);
  return response.data;
};

export const markAllProviderNotificationsRead = async () => {
  const response = await api.patch("/notifications/read-all");
  return response.data;
};

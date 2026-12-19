import api from "./api";

export const getUnreadMessageCount = async () => {
  const response = await api.get("/messages/unread-count");
  return response.data;
};

export const markMessagesRead = async (bookingId) => {
  const response = await api.patch(`/messages/${bookingId}/read`);
  return response.data;
};

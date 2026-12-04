import api from "./api";

export const getCustomerBookings = async () => {
  const response = await api.get("/bookings/customer");
  return response.data;
};

export const getProviderBookings = async () => {
  const response = await api.get("/bookings/provider");
  return response.data;
};

export const getBookingById = async (bookingId) => {
  const response = await api.get(`/bookings/${bookingId}`);
  return response.data;
};

export const updateBookingStatus = async (bookingId, statusData) => {
  const response = await api.patch(
    `/bookings/${bookingId}/status`,
    statusData
  );

  return response.data;
};
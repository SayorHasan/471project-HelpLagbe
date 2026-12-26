import api from "./api";

export const getCustomerBookings = async () => {
  const response = await api.get("/bookings/customer");
  return response.data;
};

export const getProviderBookings = async () => {
  const response = await api.get("/bookings/provider");
  return response.data;
};

export const getPendingEarlyStartRequests = async () => {
  const response = await api.get("/bookings/customer/early-start-requests");
  return response.data;
};

export const requestVerification = (bookingId, stage) =>
  api.post("/bookings/" + bookingId + "/verification-request", { stage });

export const requestEarlyStart = async (bookingId) => {
  const response = await api.post(
    `/bookings/${bookingId}/early-start-request`
  );
  return response.data;
};

export const respondToEarlyStartRequest = async (bookingId, decision) => {
  const response = await api.post(
    `/bookings/${bookingId}/early-start-decision`,
    { decision }
  );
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

export const uploadBookingEvidence = async (bookingId, { beforeImages = [], afterImages = [] }) => {
  const formData = new FormData();
  beforeImages.forEach((image) => formData.append("beforeImages", image));
  afterImages.forEach((image) => formData.append("afterImages", image));

  const response = await api.post(`/bookings/${bookingId}/evidence`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
};
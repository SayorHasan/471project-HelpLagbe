import api from "./api";

export const submitBookingReview = async (bookingId, reviewData) => {
  const response = await api.post(
    `/reviews/booking/${bookingId}`,
    reviewData
  );

  return response.data;
};

export const getMyReviews = async () => {
  const response = await api.get("/reviews/provider/me");
  return response.data;
};


export const getMyCustomerReviews = async () => {
  const response = await api.get("/reviews/customer/me");
  return response.data;
};

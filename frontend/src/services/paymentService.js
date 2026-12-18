import api from "./api";

export const getPaymentNotices = () =>
  api.get("/payments/notices").then((response) => response.data.notices || []);

export const startCheckout = (bookingId) =>
  api.post(`/payments/bookings/${bookingId}/checkout`).then((response) => response.data);

export const refreshPayment = (bookingId) =>
  api.post(`/payments/bookings/${bookingId}/refresh`).then((response) => response.data);


export const requestCashPayment = (bookingId) =>
  api.post(`/payments/bookings/${bookingId}/cash`).then((response) => response.data);

export const confirmCashPayment = (bookingId, received) =>
  api.post(`/payments/bookings/${bookingId}/cash/confirm`, { received }).then((response) => response.data);

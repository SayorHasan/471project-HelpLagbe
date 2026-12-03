
import api from "./api";

export const getRequestQuotations = async (requestId) => {
  const response = await api.get(
    `/quotations/request/${requestId}`
  );

  return response.data;
};

export const acceptQuotation = async (quotationId, requestId) => {
  const response = await api.post(
    `/bookings/accept/${quotationId}`,
    { requestId }
  );

  return response.data;
};
export const createQuotation = async (requestId, quotationData) => {
  const response = await api.post(
    `/quotations/${requestId}`,
    quotationData
  );

  return response.data;
};
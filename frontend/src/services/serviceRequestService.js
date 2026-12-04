
import api from "./api";

export const getMyServiceRequests = async () => {
  const response = await api.get("/service-requests/my");
  return response.data;
};

export const createServiceRequest = async (requestData) => {
  const response = await api.post("/service-requests", requestData);
  return response.data;
};

export const updateServiceRequest = async (requestId, requestData) => {
  const response = await api.patch(
    `/service-requests/${encodeURIComponent(requestId)}`,
    requestData
  );
  return response.data;
};

export const cancelServiceRequest = async (requestId) => {
  const response = await api.post(
    `/service-requests/${encodeURIComponent(requestId)}/cancel`
  );
  return response.data;
};

export const getOpenServiceRequests = async () => {
  const response = await api.get("/service-requests/open");
  return response.data;
};

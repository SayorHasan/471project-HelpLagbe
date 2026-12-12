
import api from "./api";

export const getMyServiceRequests = async () => {
  const response = await api.get("/service-requests/my");
  return response.data;
};

export const createServiceRequest = async (requestData) => {
  const formData = new FormData();
  const { referenceFiles = [], ...payload } = requestData;
  formData.append("payload", JSON.stringify(payload));
  referenceFiles.forEach((file) => formData.append("referenceImages", file));
  const response = await api.post("/service-requests", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
};

export const updateServiceRequest = async (requestId, requestData) => {
  const formData = new FormData();
  const { referenceFiles = [], ...payload } = requestData;
  formData.append("payload", JSON.stringify(payload));
  referenceFiles.forEach((file) => formData.append("referenceImages", file));
  const response = await api.patch(
    `/service-requests/${encodeURIComponent(requestId)}`,
    formData,
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return response.data;
};

export const cancelServiceRequest = async (requestId, cancellationReason) => {
  const response = await api.post(
    `/service-requests/${encodeURIComponent(requestId)}/cancel`,
    { cancellationReason }
  );
  return response.data;
};

export const getOpenServiceRequests = async () => {
  const response = await api.get("/service-requests/open");
  return response.data;
};

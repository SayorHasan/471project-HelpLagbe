import api from "./api";

export const createComplaint = async (complaintData) => {
  const response = await api.post("/complaints", complaintData, complaintData instanceof FormData
    ? { headers: { "Content-Type": "multipart/form-data" } } : undefined);
  return response.data;
};

export const getMyComplaints = async (params = {}) => {
  const response = await api.get("/complaints/me", { params: { counts: true, ...params } });
  return response.data;
};

export const getMyComplaint = async (complaintId) =>
  (await api.get(`/complaints/${complaintId}`)).data;

export const getAllComplaints = async (status = "", params = {}) => {
  const response = await api.get("/complaints", {
    params: { counts: true, ...params, ...(status ? { status } : {}) },
  });
  return response.data;
};

export const updateComplaintStatus = async (complaintId, statusData) => {
  const response = await api.patch(
    `/complaints/${complaintId}/status`,
    statusData
  );
  return response.data;
};

export const sendComplaintMessage = async (complaintId, data) => {
  const response = await api.post(`/complaints/${complaintId}/messages`, data,
    data instanceof FormData ? { headers: { "Content-Type": "multipart/form-data" } } : undefined);
  return response.data;
};

export const getComplaintMessages = async (complaintId) =>
  (await api.get(`/complaints/${complaintId}/messages`)).data;

export const enforceComplaint = async (complaintId, data) =>
  (await api.post(`/complaints/${complaintId}/enforce`, data)).data;

export const downloadComplaintEvidence = async (complaintId, fileId) =>
  (await api.get(`/complaints/${complaintId}/evidence/${fileId}`, { responseType: "blob" })).data;

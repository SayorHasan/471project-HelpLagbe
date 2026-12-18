import api from "./api";

export const createComplaint = async (complaintData) => {
  const response = await api.post("/complaints", complaintData);
  return response.data;
};

export const getMyComplaints = async (params = {}) => {
  const response = await api.get("/complaints/me", { params });
  return response.data;
};

export const getAllComplaints = async (status = "", params = {}) => {
  const response = await api.get("/complaints", {
    params: { ...params, ...(status ? { status } : {}) },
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

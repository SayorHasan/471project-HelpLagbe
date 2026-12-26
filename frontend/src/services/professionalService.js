import api from "./api";

const pendingProfessionalRequests = new Map();

export const searchProfessionals = (filters, signal) =>
  api.get("/professionals", { params: filters, signal }).then((res) => res.data);

export const getProfessionalSuggestions = (keyword, signal) =>
  api.get("/professionals/suggestions", { params: { keyword }, signal })
    .then((res) => res.data.suggestions || []);

export const getProfessional = (id) => {
  const pendingRequest = pendingProfessionalRequests.get(id);
  if (pendingRequest) return pendingRequest;

  const request = api
    .get(`/professionals/${id}`)
    .then((res) => res.data)
    .finally(() => {
      if (pendingProfessionalRequests.get(id) === request) {
        pendingProfessionalRequests.delete(id);
      }
    });

  pendingProfessionalRequests.set(id, request);
  return request;
};

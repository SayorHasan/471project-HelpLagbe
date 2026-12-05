import api from "./api";

export const searchProfessionals = (filters) =>
  api.get("/professionals", { params: filters }).then((res) => res.data);

export const getProfessional = (id) =>
  api.get(`/professionals/${id}`).then((res) => res.data);
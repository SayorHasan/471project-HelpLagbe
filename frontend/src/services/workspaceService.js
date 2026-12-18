import api from "./api";

export const getWorkspace = (bookingId) =>
  api.get(`/workspaces/${bookingId}`).then((res) => res.data);

export const getMessages = (bookingId) =>
  api.get(`/workspaces/${bookingId}/messages`).then((res) => res.data);

export const sendMessage = (bookingId, text) =>
  api.post(`/workspaces/${bookingId}/messages`, { text }).then((res) => res.data);

export const shareImage = (bookingId, file, caption) => {
  const form = new FormData();
  form.append("image", file);
  form.append("caption", caption || "");
  return api
    .post(`/workspaces/${bookingId}/images`, form, { headers: { "Content-Type": "multipart/form-data" } })
    .then((res) => res.data);
};

export const getWorkspaceImage = (bookingId, filename) =>
  api
    .get(
      `/workspaces/bookings/${bookingId}/files/${encodeURIComponent(filename)}`,
      { responseType: "blob" }
    )
    .then((res) => res.data);
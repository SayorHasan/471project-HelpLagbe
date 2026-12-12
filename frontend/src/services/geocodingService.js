import api from "./api";

export const searchAddresses = async (query, signal) => {
  const response = await api.get("/geocoding/search", {
    params: { q: query },
    signal,
  });
  return response.data.locations;
};

export const reverseGeocode = async ({ lat, lng }, signal) => {
  const response = await api.get("/geocoding/reverse", {
    params: { lat, lon: lng },
    signal,
  });
  return response.data.location.display_name;
};
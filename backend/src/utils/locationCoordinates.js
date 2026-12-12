export const toLocationCoordinates = (lat, lng) => {
  if (
    lat === null ||
    lat === undefined ||
    lat === "" ||
    lng === null ||
    lng === undefined ||
    lng === ""
  ) {
    return null;
  }
  const coordinates = { lat: Number(lat), lng: Number(lng) };
  if (
    !Number.isFinite(coordinates.lat) ||
    coordinates.lat < -90 ||
    coordinates.lat > 90 ||
    !Number.isFinite(coordinates.lng) ||
    coordinates.lng < -180 ||
    coordinates.lng > 180
  ) {
    return null;
  }
  return coordinates;
};

export const isValidLocationCoordinates = (coordinates) =>
  coordinates !== null &&
  typeof coordinates === "object" &&
  !Array.isArray(coordinates) &&
  Number.isFinite(coordinates.lat) &&
  coordinates.lat >= -90 &&
  coordinates.lat <= 90 &&
  Number.isFinite(coordinates.lng) &&
  coordinates.lng >= -180 &&
  coordinates.lng <= 180;
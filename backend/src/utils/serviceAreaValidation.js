import { SERVICE_AREAS } from "./serviceOptions.js";

// Providers are notified and matched by service area, so a request without a
// valid area would reach no one. Must be exactly one of the listed areas
// (the same list the model's enum and the request form use).
export const getServiceAreaError = (area) =>
  typeof area === "string" && SERVICE_AREAS.includes(area)
    ? null
    : "Select a service area from the list so matching providers can be notified.";

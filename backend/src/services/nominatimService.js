import { toLocationCoordinates } from "../utils/locationCoordinates.js";

const NOMINATIM_URL = "https://nominatim.openstreetmap.org";
const MIN_REQUEST_INTERVAL_MS = 1000;
const MAX_CACHE_ENTRIES = 1000;
const cache = new Map();
const inFlightRequests = new Map();
let requestQueue = Promise.resolve();
let nextRequestAt = 0;

const getCached = (key) => {
  if (!cache.has(key)) return undefined;
  const value = cache.get(key);
  cache.delete(key);
  cache.set(key, value);
  return value;
};

const cacheResult = (key, value) => {
  cache.set(key, value);
  if (cache.size > MAX_CACHE_ENTRIES) {
    cache.delete(cache.keys().next().value);
  }
  return value;
};

const getOrLoad = (key, load) => {
  const cached = getCached(key);
  if (cached !== undefined) return Promise.resolve(cached);
  if (inFlightRequests.has(key)) return inFlightRequests.get(key);

  const request = load()
    .then((value) => cacheResult(key, value))
    .finally(() => inFlightRequests.delete(key));
  inFlightRequests.set(key, request);
  return request;
};

const requestNominatim = (url) => {
  const request = requestQueue.then(async () => {
    const wait = Math.max(0, nextRequestAt - Date.now());
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }

    nextRequestAt = Date.now() + MIN_REQUEST_INTERVAL_MS;
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": process.env.NOMINATIM_USER_AGENT || "HelpLagbe/1.0",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      throw new Error(`Nominatim returned HTTP ${response.status}.`);
    }
    return response.json();
  });

  requestQueue = request.catch(() => {});
  return request;
};

export const searchAddresses = async (query) => {
  const normalizedQuery = query.trim().replace(/\s+/g, " ");
  const key = `search:${normalizedQuery.toLowerCase()}`;

  return getOrLoad(key, async () => {
    const params = new URLSearchParams({
      q: normalizedQuery,
      format: "jsonv2",
      addressdetails: "1",
      "accept-language": "en",
      limit: "5",
      countrycodes: "bd",
    });
    const results = await requestNominatim(
      `${NOMINATIM_URL}/search?${params.toString()}`
    );
    return Array.isArray(results)
      ? results.flatMap((result) => {
          const coordinates = toLocationCoordinates(result.lat, result.lon);
          if (!coordinates || !result.display_name) return [];
          return [
            {
              place_id: result.place_id,
              display_name: result.display_name,
              ...(result.address && { address: result.address }),
              lat: coordinates.lat,
              lon: coordinates.lng,
            },
          ];
        })
      : [];
  });
};

export const reverseGeocode = async ({ lat, lng }) => {
  const coordinates = toLocationCoordinates(lat, lng);
  if (!coordinates) throw new Error("Invalid location coordinates.");

  const key = `reverse:${coordinates.lat.toFixed(5)}:${coordinates.lng.toFixed(5)}`;
  return getOrLoad(key, async () => {
    const params = new URLSearchParams({
      lat: String(coordinates.lat),
      lon: String(coordinates.lng),
      format: "jsonv2",
      addressdetails: "1",
      "accept-language": "en",
    });
    const result = await requestNominatim(
      `${NOMINATIM_URL}/reverse?${params.toString()}`
    );
    return result.display_name
      ? { display_name: result.display_name, ...(result.address && { address: result.address }) }
      : null;
  });
};

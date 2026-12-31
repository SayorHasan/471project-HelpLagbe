
import axios from "axios";
import { getDeviceId } from "../utils/deviceIdentity";

const DEFAULT_API_URL = "http://localhost:3000/api";
const configuredApiUrl = import.meta.env.VITE_API_URL?.trim() || DEFAULT_API_URL;
const apiOrigin = configuredApiUrl
  .replace(/(?:\/api)+\/?$/i, "")
  .replace(/\/+$/, "");
export const API_URL = `${apiOrigin}/api`;
let csrfToken = "";
let csrfRequest = null;

export const setCsrfToken = (token) => {
  csrfToken = typeof token === "string" ? token : "";
};

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

export const getSessionBootstrap = async () => {
  if (!csrfRequest) {
    csrfRequest = api
      .get("/auth/csrf")
      .then((response) => {
        const token = response.data?.csrfToken;
        if (typeof token !== "string" || !token) {
          throw new Error("The server did not provide a CSRF token.");
        }
        csrfToken = token;
        return response.data;
      })
      .finally(() => {
        csrfRequest = null;
      });
  }

  return csrfRequest;
};

export const getCsrfToken = async () =>
  csrfToken || (await getSessionBootstrap()).csrfToken;

api.interceptors.request.use(
  async (config) => {
    if (typeof window !== "undefined" && window.crypto) {
      config.headers["X-Device-Id"] = getDeviceId();
    }
    if (!["get", "head", "options"].includes(config.method?.toLowerCase())) {
      config.headers["X-CSRF-Token"] = await getCsrfToken();
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || "";
    if (
      error.response?.status === 401 &&
      !url.startsWith("/auth/") &&
      typeof window !== "undefined"
    ) {
      window.dispatchEvent(new Event("auth:session-expired"));
    }
    return Promise.reject(error);
  }
);

export default api;

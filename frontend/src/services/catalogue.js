import { useSyncExternalStore } from "react";
import api from "./api";
import { SERVICE_AREAS } from "../constants/serviceOptions";
import { serviceRequestCategories } from "./serviceCatalog";

let state = { areas: [...SERVICE_AREAS], categories: [...serviceRequestCategories], announcement:"" };
const subscribers = new Set();
const subscribe = callback => { subscribers.add(callback); return () => subscribers.delete(callback); };
export const useCatalogue = () => useSyncExternalStore(subscribe, () => state);
export async function loadCatalogue() {
  try {
    const { data } = await api.get("/operations/catalogue");
    if (!Array.isArray(data.areas) || !Array.isArray(data.categories) || JSON.stringify(data) === JSON.stringify(state)) return;
    SERVICE_AREAS.splice(0, SERVICE_AREAS.length, ...data.areas);
    serviceRequestCategories.splice(0, serviceRequestCategories.length, ...data.categories);
    state = data;
    subscribers.forEach(cb => cb());
  } catch { /* Keep the last known catalogue when the API is unavailable. */ }
}

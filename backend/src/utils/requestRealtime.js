import { emitToApprovedProviders, emitToUsers } from "../realtime.js";

// A direct request is private, including its realtime updates.
export function emitRequestToProviders(targetProvider, payload) {
  if (targetProvider) {
    emitToUsers([targetProvider], "request:updated", payload);
  } else {
    emitToApprovedProviders("request:updated", payload);
  }
}

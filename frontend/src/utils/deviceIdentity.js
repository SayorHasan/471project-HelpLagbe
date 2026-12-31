let deviceId = "";

export const getDeviceId = () => {
  if (deviceId) return deviceId;
  try {
    const saved = localStorage.getItem("helplagbe:device-id");
    if (saved && /^[A-Za-z0-9._:-]{1,128}$/.test(saved)) {
      deviceId = saved;
      return deviceId;
    }
  } catch {
    // The in-memory token still works when browser storage is unavailable.
  }

  const random = crypto.getRandomValues(new Uint8Array(16));
  deviceId = crypto.randomUUID?.() || Array.from(random, (byte) => byte.toString(16).padStart(2, "0")).join("");
  try {
    localStorage.setItem("helplagbe:device-id", deviceId);
  } catch {
    // Keep the current token even when it cannot be persisted.
  }
  return deviceId;
};

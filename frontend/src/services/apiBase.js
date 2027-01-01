// Vercel previews have their own cookie origin. Use the rewrites in vercel.json
// even if a preview inherited the production frontend's URL.
export function apiBase(configured, hostname) {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  const url = configured?.trim() || (local ? "http://localhost:3000" : "");
  if (hostname.endsWith(".vercel.app") &&
      /^https:\/\/(helplagbeproject\.vercel\.app|helplagbe-backend\.onrender\.com)(?:\/api)?\/?$/i.test(url)) return "/api";
  if (!local && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(url)) return "/api";
  return url.replace(/\/+$/, "").replace(/(?:\/api)+$/i, "") + "/api";
}

// Only safe session bootstrap reads may be retried. Never replay a login POST.
export async function readSession(get) {
  try {
    return await get();
  } catch (error) {
    if (error.code !== "ERR_NETWORK" || globalThis.navigator?.onLine === false) throw error;
    await new Promise(resolve => setTimeout(resolve, 500));
    return get();
  }
}

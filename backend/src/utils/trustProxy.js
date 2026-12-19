// How many reverse proxies sit in front of the server. Express uses this to
// read the visitor's real IP, which the rate limiters count by.
// Hosting platforms normally add one proxy, so production defaults to 1.
// Never trust every proxy: visitors could then fake their IP to avoid limits.
export const getTrustedProxyHops = (env = process.env) => {
  const value = env.TRUST_PROXY_HOPS?.trim();
  if (!value) return env.NODE_ENV === "production" ? 1 : 0;

  if (!/^\d+$/.test(value)) {
    throw new Error("TRUST_PROXY_HOPS must be a whole number, such as 0 or 1.");
  }
  return Number(value);
};

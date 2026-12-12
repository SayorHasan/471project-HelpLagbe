export const getClientOrigin = () => {
  const clientUrl = process.env.CLIENT_URL;
  if (!clientUrl) return undefined;

  try {
    return new URL(clientUrl).origin;
  } catch {
    throw new Error("CLIENT_URL must be a valid absolute URL.");
  }
};

export const getClientOrigin = () => {
  const clientUrl = process.env.CLIENT_URL?.trim();
  if (!clientUrl) {
    return process.env.NODE_ENV === "production"
      ? false
      : "http://localhost:5173";
  }

  try {
    return new URL(clientUrl).origin;
  } catch {
    throw new Error("CLIENT_URL must be a valid absolute URL.");
  }
};

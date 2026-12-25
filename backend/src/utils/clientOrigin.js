export const getClientOrigin = () => {
  const clientUrl =
    process.env.FRONTEND_URL?.trim() || process.env.CLIENT_URL?.trim();
  if (!clientUrl) {
    return process.env.NODE_ENV === "production"
      ? false
      : "http://localhost:5173";
  }

  try {
    return new URL(clientUrl).origin;
  } catch {
    throw new Error("FRONTEND_URL or CLIENT_URL must be a valid absolute URL.");
  }
};


export const isAllowedSocketOrigin = (origin) =>
  !origin || origin === getClientOrigin();

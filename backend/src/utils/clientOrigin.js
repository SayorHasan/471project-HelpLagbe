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

// Browsers attach the Origin header to WebSocket requests and pages cannot
// fake it. Requests without one are same-site or do not come from a web page,
// and they still have to pass the login check.
export const isAllowedSocketOrigin = (origin) =>
  !origin || origin === getClientOrigin();

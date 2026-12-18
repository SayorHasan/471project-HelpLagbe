export const getRealtimeRooms = ({
  userId,
  role,
  providerApproved,
  serviceAreas = [],
}) => {
  if (!userId) {
    throw new Error("An authenticated user ID is required.");
  }

  const rooms = [`user:${userId}`];
  if (role) {
    rooms.push(`role:${role}`);
  }
  if (Array.isArray(serviceAreas)) {
    for (const area of serviceAreas) {
      if (typeof area === "string" && area.trim()) {
        rooms.push(`area:${area.trim()}`);
      }
    }
  }
  if (role === "provider" && providerApproved) {
    rooms.push("providers:approved");
  }
  return [...new Set(rooms)];
};

export const publishToUsers = (socketServer, userIds, event, payload) => {
  for (const userId of new Set(userIds.filter(Boolean).map(String))) {
    socketServer.to(`user:${userId}`).emit(event, payload);
  }
};

export const publishToApprovedProviders = (socketServer, event, payload) => {
  socketServer.to("providers:approved").emit(event, payload);
};
